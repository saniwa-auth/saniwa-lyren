use crate::contract::loose::{LooseAnswer, LoosePlugin, LooseResponse};
use crate::contract::{
    Answer, ClaimReceipt, Granted, Operation, Plugin, Record, RecordOf, Response, Row, Storage,
};
use crate::domain::{ClientId, Grant, Refusal, Request, Time, TokenId};
use crate::plugins::conditional_update::{self, ConditionalUpdate};
use crate::plugins::read_then_write::{self, ReadThenWrite};
use crate::plugins::reset_then_claim::{self, ResetThenClaim};
use crate::plugins::storage::{Columns, ConstantExpiry, DropsExpiry, KeepsExpiry};

// Identifiers are the only bounded inputs: any UTF-8 text of 1 to TEXT_BYTES bytes.
const TEXT_BYTES: usize = 4;

fn any_text() -> String {
    let bytes: [u8; TEXT_BYTES] = kani::any();
    let length: usize = kani::any();
    kani::assume(length >= 1 && length <= TEXT_BYTES);
    let text = std::str::from_utf8(&bytes[..length]);
    kani::assume(text.is_ok());
    text.unwrap().to_owned()
}

fn any_client() -> ClientId {
    ClientId::parse(&any_text()).unwrap()
}

fn any_token() -> TokenId {
    TokenId::parse(&any_text()).unwrap()
}

fn any_time() -> Time {
    Time::from_unix_seconds(kani::any())
}

fn any_request() -> Request {
    Request::new(any_client(), any_token(), any_time())
}

fn any_grant() -> Grant {
    Grant::new(any_client(), any_time())
}

fn any_columns() -> Columns {
    Columns::new(any_client(), any_time())
}

fn any_row() -> Row<Columns> {
    if kani::any() {
        Row::Unused(any_columns())
    } else {
        Row::Used {
            record: any_columns(),
            by: any_token(),
        }
    }
}

fn any_refusal() -> Refusal {
    match kani::any::<u8>() {
        0 => Refusal::UnknownCode,
        1 => Refusal::OtherClient,
        2 => Refusal::Expired,
        3 => Refusal::AlreadyUsed,
        _ => Refusal::UnexpectedResponse,
    }
}

fn any_granted() -> Granted {
    Granted::redeem(ClaimReceipt::for_verification())
}

fn any_response() -> Response<Columns> {
    match kani::any::<u8>() {
        0 => Response::Saw(any_row()),
        1 => Response::Wrote,
        2 => Response::Claimed(ClaimReceipt::for_verification()),
        3 => Response::Missed,
        _ => Response::Quiet,
    }
}

fn any_loose_response() -> LooseResponse<Columns> {
    match kani::any::<u8>() {
        0 => LooseResponse::Saw(any_row()),
        1 => LooseResponse::Wrote,
        2 => LooseResponse::Claimed,
        3 => LooseResponse::Missed,
        _ => LooseResponse::Quiet,
    }
}

fn any_correct_state() -> conditional_update::State {
    use conditional_update::State;
    match kani::any::<u8>() {
        0 => State::Reading(any_request()),
        1 => State::Claiming,
        2 => State::Granted(any_granted()),
        _ => State::Refused(any_refusal()),
    }
}

fn any_naive_state() -> read_then_write::State<Columns> {
    use read_then_write::State;
    match kani::any::<u8>() {
        0 => State::Reading(any_request()),
        1 => State::Writing(any_row()),
        2 => State::Granted,
        _ => State::Refused(any_refusal()),
    }
}

fn any_reset_state() -> reset_then_claim::State<Columns> {
    use reset_then_claim::State;
    match kani::any::<u8>() {
        0 => State::Reading(any_request()),
        1 => State::Resetting(any_columns()),
        2 => State::Claiming,
        3 => State::Granted(any_granted()),
        _ => State::Refused(any_refusal()),
    }
}

fn starts_without_success<P: Plugin>(plugin: P) {
    let state = plugin.begin(any_request());
    assert!(
        !matches!(P::answer(&state), Answer::Granted(_)),
        "fresh: a plugin does not start as granted"
    );
}

fn never_writes<P: Plugin>(plugin: P, state: P::State) {
    let operation = plugin.next(&state);
    kani::cover!(matches!(operation, Operation::Rest));
    assert!(
        !matches!(operation, Operation::Write(_)),
        "no_write: a plugin never writes unconditionally"
    );
}

fn earns_success<P: Plugin>(plugin: P, state: P::State, response: Response<RecordOf<P::Storage>>) {
    let was_granted = matches!(P::answer(&state), Answer::Granted(_));
    let claimed = matches!(response, Response::Claimed(_));
    let next = plugin.resume(state, response);
    let is_granted = matches!(P::answer(&next), Answer::Granted(_));
    kani::cover!(is_granted && claimed);
    assert!(
        !is_granted || was_granted || claimed,
        "earned: success needs an earlier success or a claim"
    );
}

#[kani::proof]
#[kani::unwind(6)]
fn correct_fresh() {
    starts_without_success(ConditionalUpdate::<KeepsExpiry>::new());
}

#[kani::proof]
#[kani::unwind(6)]
fn correct_no_write() {
    never_writes(ConditionalUpdate::<KeepsExpiry>::new(), any_correct_state());
}

#[kani::proof]
#[kani::unwind(6)]
fn correct_earned() {
    earns_success(
        ConditionalUpdate::<KeepsExpiry>::new(),
        any_correct_state(),
        any_response(),
    );
}

// One uninterrupted exchange of a freshly issued code, with storage, plugin and columns together.
fn honors_expiry<S: Storage>() {
    let plugin = ConditionalUpdate::<S>::new();
    let grant = any_grant();
    let request = any_request();
    let record = S::encode(&grant);
    let stored =
        <S::Record as Record>::from_columns(record.client().clone(), record.deadline()).unwrap();

    let state = plugin.begin(request.clone());
    let state = plugin.resume(state, Response::Saw(Row::Unused(stored)));
    if matches!(plugin.next(&state), Operation::Claim) {
        let state = plugin.resume(state, Response::Claimed(ClaimReceipt::for_verification()));
        assert!(
            matches!(
                <ConditionalUpdate<S> as Plugin>::answer(&state),
                Answer::Granted(_)
            ),
            "a claimed exchange succeeds"
        );
        kani::cover!(true, "an exchange can succeed");
        assert!(
            request.client() == grant.client(),
            "only the issued client succeeds"
        );
        assert!(
            request.now() < grant.expires_at(),
            "an expired code never succeeds"
        );
    }
}

#[kani::proof]
#[kani::unwind(6)]
fn keeps_expiry_honors_expiry() {
    honors_expiry::<KeepsExpiry>();
}

#[kani::proof]
#[kani::unwind(6)]
#[kani::should_panic]
fn drops_expiry_honors_expiry() {
    honors_expiry::<DropsExpiry>();
}

#[kani::proof]
#[kani::unwind(6)]
#[kani::should_panic]
fn constant_expiry_honors_expiry() {
    honors_expiry::<ConstantExpiry>();
}

fn round_trips<S: Storage>() {
    let grant = any_grant();
    let record = S::encode(&grant);
    let stored =
        <S::Record as Record>::from_columns(record.client().clone(), record.deadline()).unwrap();
    assert!(S::decode(&stored) == grant, "decode(encode(g)) == g");
}

#[kani::proof]
#[kani::unwind(6)]
fn keeps_expiry_round_trips() {
    round_trips::<KeepsExpiry>();
}

#[kani::proof]
#[kani::unwind(6)]
#[kani::should_panic]
fn drops_expiry_round_trips() {
    round_trips::<DropsExpiry>();
}

#[kani::proof]
#[kani::unwind(6)]
#[kani::should_panic]
fn constant_expiry_round_trips() {
    round_trips::<ConstantExpiry>();
}

#[kani::proof]
#[kani::unwind(6)]
fn naive_fresh() {
    let plugin = ReadThenWrite::<KeepsExpiry>::new();
    let state = plugin.begin(any_request());
    assert!(
        <ReadThenWrite<KeepsExpiry> as LoosePlugin>::answer(&state) != LooseAnswer::Granted,
        "fresh: a plugin does not start as granted"
    );
}

#[kani::proof]
#[kani::unwind(6)]
#[kani::should_panic]
fn naive_no_write() {
    let plugin = ReadThenWrite::<KeepsExpiry>::new();
    assert!(
        !matches!(plugin.next(&any_naive_state()), Operation::Write(_)),
        "no_write: a plugin never writes unconditionally"
    );
}

#[kani::proof]
#[kani::unwind(6)]
#[kani::should_panic]
fn naive_earned() {
    type Naive = ReadThenWrite<KeepsExpiry>;
    let plugin = Naive::new();
    let state = any_naive_state();
    let response = any_loose_response();
    let was_granted = <Naive as LoosePlugin>::answer(&state) == LooseAnswer::Granted;
    let claimed = matches!(response, LooseResponse::Claimed);
    let next = plugin.resume(state, response);
    assert!(
        <Naive as LoosePlugin>::answer(&next) != LooseAnswer::Granted || was_granted || claimed,
        "earned: success needs an earlier success or a claim"
    );
}

#[kani::proof]
#[kani::unwind(6)]
fn reset_fresh() {
    starts_without_success(ResetThenClaim::<KeepsExpiry>::new());
}

#[kani::proof]
#[kani::unwind(6)]
#[kani::should_panic]
fn reset_no_write() {
    never_writes(ResetThenClaim::<KeepsExpiry>::new(), any_reset_state());
}

#[kani::proof]
#[kani::unwind(6)]
fn reset_earned() {
    earns_success(
        ResetThenClaim::<KeepsExpiry>::new(),
        any_reset_state(),
        any_response(),
    );
}
