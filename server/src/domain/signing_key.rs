use std::collections::BTreeSet;
use std::fmt;

use aws_lc_rs::digest::{SHA256, digest};
use aws_lc_rs::rsa::{KeyPair, PublicKey, PublicKeyComponents};
use aws_lc_rs::signature::KeyPair as _;
use base64::Engine as _;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use rustls_pki_types::pem::{PemObject, SectionKind};
use serde_json::{Value, json};

const MIN_MODULUS_BITS: usize = 2048;
const RSA_ENCRYPTION: [u8; 15] =
    [0x30, 0x0D, 0x06, 0x09, 0x2A, 0x86, 0x48, 0x86, 0xF7, 0x0D, 0x01, 0x01, 0x01, 0x05, 0x00];

pub struct Pem<'a>(&'a [u8]);

impl<'a> Pem<'a> {
    pub fn new(bytes: &'a [u8]) -> Self {
        Self(bytes)
    }

    fn only_section(&self) -> Result<(SectionKind, Vec<u8>), KeyError> {
        let mut sections = <(SectionKind, Vec<u8>)>::pem_slice_iter(self.0);
        match (sections.next(), sections.next()) {
            (Some(Ok(section)), None) => Ok(section),
            _ => Err(KeyError::NotOnePemSection),
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum KeyError {
    NotOnePemSection,
    UnsupportedSection,
    Rejected,
    TooSmall,
}

#[derive(Clone, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub struct KeyId(String);

impl KeyId {
    pub fn as_str(&self) -> &str {
        &self.0
    }
}

#[derive(Debug)]
struct PublicJwk {
    kid: KeyId,
    n: String,
    e: String,
}

impl PublicJwk {
    fn of(key: &PublicKey) -> Self {
        let components = PublicKeyComponents::<Vec<u8>>::from(key);
        let n = URL_SAFE_NO_PAD.encode(&components.n);
        let e = URL_SAFE_NO_PAD.encode(&components.e);
        Self { kid: thumbprint(&e, &n), n, e }
    }

    fn to_json(&self) -> Value {
        json!({
            "kty": "RSA",
            "use": "sig",
            "alg": "RS256",
            "kid": self.kid.as_str(),
            "n": self.n,
            "e": self.e,
        })
    }
}

pub struct SigningKey {
    key_pair: KeyPair,
    jwk: PublicJwk,
}

impl SigningKey {
    pub fn from_pem(pem: Pem<'_>) -> Result<Self, KeyError> {
        let (kind, der) = pem.only_section()?;
        let key_pair = private_key(kind, &der)?;
        let jwk = PublicJwk::of(key_pair.public_key());
        Ok(Self { key_pair, jwk })
    }

    pub fn kid(&self) -> &KeyId {
        &self.jwk.kid
    }

    pub fn key_pair(&self) -> &KeyPair {
        &self.key_pair
    }
}

impl fmt::Debug for SigningKey {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.debug_struct("SigningKey").field("kid", &self.jwk.kid).finish()
    }
}

#[derive(Debug)]
pub struct PublishedKey(PublicJwk);

impl PublishedKey {
    pub fn from_pem(pem: Pem<'_>) -> Result<Self, KeyError> {
        let (kind, der) = pem.only_section()?;
        let jwk = match kind {
            SectionKind::PublicKey => public_key_jwk(&der)?,
            _ => PublicJwk::of(private_key(kind, &der)?.public_key()),
        };
        Ok(Self(jwk))
    }
}

#[derive(Debug, PartialEq, Eq)]
pub struct RepeatedKeyId(pub KeyId);

#[derive(Debug)]
pub struct KeySet {
    signing: SigningKey,
    published: Vec<PublishedKey>,
}

impl KeySet {
    pub fn new(
        signing: SigningKey,
        published: Vec<PublishedKey>,
    ) -> Result<Self, RepeatedKeyId> {
        let repeated = {
            let mut seen = BTreeSet::from([signing.kid()]);
            published.iter().map(|key| &key.0.kid).find(|kid| !seen.insert(*kid)).cloned()
        };
        match repeated {
            Some(kid) => Err(RepeatedKeyId(kid)),
            None => Ok(Self { signing, published }),
        }
    }

    pub fn signing_key(&self) -> &SigningKey {
        &self.signing
    }

    pub fn jwks(&self) -> JwksDocument {
        let keys: Vec<Value> = std::iter::once(&self.signing.jwk)
            .chain(self.published.iter().map(|key| &key.0))
            .map(PublicJwk::to_json)
            .collect();
        JwksDocument(json!({ "keys": keys }).to_string().into_bytes())
    }
}

pub struct JwksDocument(Vec<u8>);

impl JwksDocument {
    pub fn as_bytes(&self) -> &[u8] {
        &self.0
    }
}

fn private_key(kind: SectionKind, der: &[u8]) -> Result<KeyPair, KeyError> {
    let parsed = match kind {
        SectionKind::PrivateKey => KeyPair::from_pkcs8(der),
        SectionKind::RsaPrivateKey => KeyPair::from_der(der),
        _ => return Err(KeyError::UnsupportedSection),
    };
    parsed.map_err(|_| KeyError::Rejected)
}

fn public_key_jwk(der: &[u8]) -> Result<PublicJwk, KeyError> {
    // aws-lc-rs also reads a key that is only for RSA-PSS, and drops this restriction.
    if !names_rsa_encryption(der) {
        return Err(KeyError::Rejected);
    }
    let key = PublicKey::from_der(der).map_err(|_| KeyError::Rejected)?;
    if modulus_bits(&PublicKeyComponents::<Vec<u8>>::from(&key).n) < MIN_MODULUS_BITS {
        return Err(KeyError::TooSmall);
    }
    Ok(PublicJwk::of(&key))
}

fn names_rsa_encryption(spki: &[u8]) -> bool {
    let header = match spki.get(1) {
        Some(first) if *first >= 0x80 => 2 + usize::from(first & 0x7F),
        _ => 2,
    };
    spki.get(header..).is_some_and(|members| members.starts_with(&RSA_ENCRYPTION))
}

fn modulus_bits(modulus: &[u8]) -> usize {
    match modulus.iter().position(|byte| *byte != 0) {
        Some(start) => (modulus.len() - start) * 8 - modulus[start].leading_zeros() as usize,
        None => 0,
    }
}

fn thumbprint(e: &str, n: &str) -> KeyId {
    let required_members = format!(r#"{{"e":"{e}","kty":"RSA","n":"{n}"}}"#);
    KeyId(URL_SAFE_NO_PAD.encode(digest(&SHA256, required_members.as_bytes()).as_ref()))
}

#[cfg(test)]
mod tests {
    use aws_lc_rs::encoding::{AsDer, Pkcs8V1Der, PublicKeyX509Der};
    use aws_lc_rs::rsa::{KeyPair, KeySize};
    use aws_lc_rs::signature::KeyPair as _;
    use base64::Engine as _;
    use base64::engine::general_purpose::STANDARD;
    use serde_json::Value;

    use super::{
        KeyError, KeySet, Pem, PublishedKey, RSA_ENCRYPTION, RepeatedKeyId, SigningKey,
        modulus_bits, thumbprint,
    };

    const RSA_PSS: [u8; 13] =
        [0x30, 0x0B, 0x06, 0x09, 0x2A, 0x86, 0x48, 0x86, 0xF7, 0x0D, 0x01, 0x01, 0x0A];

    fn pem(label: &str, der: &[u8]) -> Vec<u8> {
        let mut text = format!("-----BEGIN {label}-----\n");
        for line in STANDARD.encode(der).as_bytes().chunks(64) {
            text.push_str(std::str::from_utf8(line).unwrap());
            text.push('\n');
        }
        text.push_str(&format!("-----END {label}-----\n"));
        text.into_bytes()
    }

    fn generate() -> KeyPair {
        KeyPair::generate(KeySize::Rsa2048).unwrap()
    }

    fn pkcs8(key: &KeyPair) -> Vec<u8> {
        let der = AsDer::<Pkcs8V1Der>::as_der(key).unwrap();
        pem("PRIVATE KEY", der.as_ref())
    }

    fn element(input: &[u8]) -> (&[u8], &[u8]) {
        let first = input[1];
        let (length, header) = if first < 0x80 {
            (usize::from(first), 2)
        } else {
            let count = usize::from(first & 0x7F);
            let length = input[2..2 + count]
                .iter()
                .fold(0_usize, |total, byte| (total << 8) | usize::from(*byte));
            (length, 2 + count)
        };
        input[header..].split_at(length)
    }

    fn pkcs1(key: &KeyPair) -> Vec<u8> {
        let der = AsDer::<Pkcs8V1Der>::as_der(key).unwrap();
        let (members, _) = element(der.as_ref());
        let (_, after_version) = element(members);
        let (_, after_algorithm) = element(after_version);
        let (inner, _) = element(after_algorithm);
        pem("RSA PRIVATE KEY", inner)
    }

    fn public(key: &KeyPair) -> Vec<u8> {
        let der = AsDer::<PublicKeyX509Der>::as_der(key.public_key()).unwrap();
        pem("PUBLIC KEY", der.as_ref())
    }

    fn sequence(members: &[&[u8]]) -> Vec<u8> {
        let content = members.concat();
        let length = u16::try_from(content.len()).unwrap().to_be_bytes();
        [&[0x30, 0x82][..], &length, &content].concat()
    }

    fn public_for(key: &KeyPair, algorithm: &[u8]) -> Vec<u8> {
        let der = AsDer::<PublicKeyX509Der>::as_der(key.public_key()).unwrap();
        let (members, _) = element(der.as_ref());
        let (_, bits) = element(members);
        pem("PUBLIC KEY", &sequence(&[algorithm, bits]))
    }

    fn pkcs8_for(key: &KeyPair, algorithm: &[u8]) -> Vec<u8> {
        let der = AsDer::<Pkcs8V1Der>::as_der(key).unwrap();
        let (members, _) = element(der.as_ref());
        let (_, after_version) = element(members);
        let (version, _) = members.split_at(members.len() - after_version.len());
        let (_, inner) = element(after_version);
        pem("PRIVATE KEY", &sequence(&[version, algorithm, inner]))
    }

    fn signing(bytes: &[u8]) -> Result<SigningKey, KeyError> {
        SigningKey::from_pem(Pem::new(bytes))
    }

    fn published(bytes: &[u8]) -> Result<PublishedKey, KeyError> {
        PublishedKey::from_pem(Pem::new(bytes))
    }

    #[test]
    fn computes_the_thumbprint_of_the_example_in_rfc_7638() {
        let n = concat!(
            "0vx7agoebGcQSuuPiLJXZptN9nndrQmbXEps2",
            "aiAFbWhM78LhWx4cbbfAAtVT86zwu1RK7aPFFxuhDR1L6tSoc_BJECPebWKRXjBZCi",
            "FV4n3oknjhMstn64tZ_2W-5JsGY4Hc5n9yBXArwl93lqt7_RN5w6Cf0h4QyQ5v-65Y",
            "GjQR0_FDW2QvzqY368QQMicAtaSqzs8KJZgnYb9c7d0zgdAZHzu6qMQvRL5hajrn1n",
            "91CbOpbISD08qNLyrdkt-bFTWhAI4vMQFh6WeZu0fM4lFd2NcRwr3XPksINHaQ-G_x",
            "BniIqbw0Ls1jF44-csFCur-kEgU8awapJzKnqDKgw",
        );
        assert_eq!(
            thumbprint("AQAB", n).as_str(),
            "NzbLsXh8uDCcd-6MNwXF4W_7noWXFZAfHkxZsRGC9Xs"
        );
    }

    #[test]
    fn reads_one_key_from_each_format() {
        let key = generate();
        let expected = signing(&pkcs8(&key)).unwrap();
        assert_eq!(signing(&pkcs1(&key)).unwrap().kid(), expected.kid());
        for bytes in [pkcs8(&key), pkcs1(&key), public(&key)] {
            assert_eq!(&published(&bytes).unwrap().0.kid, expected.kid());
        }
    }

    #[test]
    fn lists_the_signing_key_first() {
        let first = signing(&pkcs8(&generate())).unwrap();
        let kid = first.kid().clone();
        let next = published(&public(&generate())).unwrap();
        let next_kid = next.0.kid.clone();
        let set = KeySet::new(first, vec![next]).unwrap();
        let document: Value = serde_json::from_slice(set.jwks().as_bytes()).unwrap();
        let keys = document["keys"].as_array().unwrap();
        assert_eq!(keys.len(), 2);
        assert_eq!(keys[0]["kid"], kid.as_str());
        assert_eq!(keys[1]["kid"], next_kid.as_str());
        for key in keys {
            let members: Vec<&String> = key.as_object().unwrap().keys().collect();
            assert_eq!(members, ["alg", "e", "kid", "kty", "n", "use"]);
            assert_eq!(key["kty"], "RSA");
            assert_eq!(key["use"], "sig");
            assert_eq!(key["alg"], "RS256");
            assert_eq!(key["e"], "AQAB");
        }
    }

    #[test]
    fn rejects_a_repeated_key_id() {
        let key = generate();
        let other = generate();
        let first = signing(&pkcs8(&key)).unwrap();
        let kid = first.kid().clone();
        let again = published(&public(&key)).unwrap();
        assert_eq!(KeySet::new(first, vec![again]).err(), Some(RepeatedKeyId(kid)));

        let first = signing(&pkcs8(&key)).unwrap();
        let twice = vec![
            published(&public(&other)).unwrap(),
            published(&pkcs8(&other)).unwrap(),
        ];
        assert!(KeySet::new(first, twice).is_err());
    }

    #[test]
    fn shows_only_the_key_id_of_a_private_key() {
        let key = signing(&pkcs8(&generate())).unwrap();
        let expected = format!("SigningKey {{ kid: KeyId(\"{}\") }}", key.kid().as_str());
        assert_eq!(format!("{key:?}"), expected);
    }

    #[test]
    fn keeps_key_material_out_of_errors_and_debug_output() {
        let marker = "dGVzdC1vbmx5LWtleS1tYXRlcmlhbA";
        for label in ["PRIVATE KEY", "RSA PRIVATE KEY", "PUBLIC KEY", "EC PRIVATE KEY"] {
            let text = format!("-----BEGIN {label}-----\n{marker}==\n-----END {label}-----\n");
            for error in [signing(text.as_bytes()).err(), published(text.as_bytes()).err()] {
                assert!(error.is_some());
                assert!(!format!("{error:?}").contains(marker));
            }
        }

        let bytes = pkcs8(&generate());
        let set = KeySet::new(signing(&bytes).unwrap(), Vec::new()).unwrap();
        let debug = format!("{set:?}");
        let text = String::from_utf8(bytes).unwrap();
        for line in text.lines().filter(|line| line.len() == 64) {
            assert!(!debug.contains(line));
        }
        assert!(debug.contains("signing: SigningKey { kid: KeyId("));
        assert!(!debug.contains("key_pair"));
    }

    #[test]
    fn rejects_a_key_of_another_algorithm() {
        let mut private = vec![
            0x30, 0x2E, 0x02, 0x01, 0x00, 0x30, 0x05, 0x06, 0x03, 0x2B, 0x65, 0x70, 0x04, 0x22,
            0x04, 0x20,
        ];
        private.extend([7; 32]);
        let mut spki = vec![0x30, 0x2A, 0x30, 0x05, 0x06, 0x03, 0x2B, 0x65, 0x70, 0x03, 0x21, 0x00];
        spki.extend([7; 32]);
        let private = pem("PRIVATE KEY", &private);
        assert_eq!(signing(&private).err(), Some(KeyError::Rejected));
        assert_eq!(published(&private).err(), Some(KeyError::Rejected));
        assert_eq!(published(&pem("PUBLIC KEY", &spki)).err(), Some(KeyError::Rejected));
    }

    #[test]
    fn rejects_a_key_that_is_only_for_rsa_pss() {
        let key = generate();
        assert!(published(&public_for(&key, &RSA_ENCRYPTION)).is_ok());
        assert!(signing(&pkcs8_for(&key, &RSA_ENCRYPTION)).is_ok());

        let private = pkcs8_for(&key, &RSA_PSS);
        assert_eq!(published(&public_for(&key, &RSA_PSS)).err(), Some(KeyError::Rejected));
        assert_eq!(published(&private).err(), Some(KeyError::Rejected));
        assert_eq!(signing(&private).err(), Some(KeyError::Rejected));
    }

    #[test]
    fn rejects_what_is_not_one_key() {
        let key = generate();
        let twice = [pkcs8(&key), pkcs8(&key)].concat();
        for bytes in [&b""[..], &b"not a key"[..], &twice] {
            assert_eq!(signing(bytes).err(), Some(KeyError::NotOnePemSection));
        }
        assert_eq!(signing(&public(&key)).err(), Some(KeyError::UnsupportedSection));
        assert_eq!(
            signing(&pem("EC PRIVATE KEY", &[0; 16])).err(),
            Some(KeyError::UnsupportedSection)
        );
    }

    #[test]
    fn counts_the_bits_of_a_modulus() {
        let modulus = |first: u8, bytes: usize| {
            let mut modulus = vec![0xFF; bytes];
            modulus[0] = first;
            modulus_bits(&modulus)
        };
        assert_eq!(modulus(0x80, 128), 1024);
        assert_eq!(modulus(0x7F, 256), 2047);
        assert_eq!(modulus(0x80, 256), 2048);
        assert_eq!(modulus(0x00, 257), 2048);
        assert_eq!(modulus_bits(&[]), 0);
    }
}
