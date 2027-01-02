#!/bin/sh
set -eu

root=$(cd "$(dirname "$0")/.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

fail() {
  echo "FAIL: $*" >&2
  exit 1
}

# A capacity error, or a failure without a message, does not count as a detection.
only_error() {
  grep -q "error\[$1\]" "$2" || return 1
  ! grep 'error\[' "$2" | grep -qv "error\[$1\]"
}

echo "== spec"
mkdir "$work/spec"
cp "$root"/spec/*.lyr "$work/spec/"
for module in "$work"/spec/*.lyr; do
  (cd "$work/spec" && lyr check --dependent "${module##*/}")
done

echo "== proofs"
mkdir "$work/proofs"
cp "$root"/spec/*.lyr "$root"/proofs/*.lyr "$work/proofs/"
for module in "$root"/proofs/*.lyr; do
  echo "proof ${module##*/}"
  (cd "$work/proofs" && lyr check --dependent "${module##*/}")
done

for patch in "$root"/mutations/spec/*.patch; do
  name=$(basename "$patch" .patch)
  dir="$work/spec-$name"
  log="$dir/proof.log"
  echo "== spec mutation $name"
  code=E37
  case $name in
    redeem-used-code) module=properties file=reachable lemma=used_never_redeems_accepted ;;
    keep-token-on-replay) module=properties file=reachable lemma=keeps_replay ;;
    accept-replay) module=replies file=replies lemma=accepted_only_redeems ;;
    replay-before-value-checks)
      module=owner_mismatch file=owner_mismatch lemma=accepted_failed_check_rejects ;;
    revoke-on-other-replay) module=stranger_properties file=stranger lemma=rejecting_never_reports ;;
    accept-omitted-redirect) module=owner_mismatch file=owner_mismatch lemma=omitted_is_missing ;;
    accept-missing-verifier) module=pkce file=pkce lemma=missing_mismatches ;;
    accept-verifier-without-challenge) module=pkce file=pkce lemma=verifier_needs_challenge ;;
    accept-confidential-client-without-credentials)
      module=owner_mismatch file=owner_mismatch lemma=confidential_without_credentials ;;
    accept-public-client-without-pkce) module=pkce file=pkce lemma=public_client_requires_pkce ;;
    issue-to-public-client-without-challenge)
      module=pkce file=pkce lemma=public_client_issue_requires_challenge ;;
    accept-revoked-token)
      module=access_refusals file=access_refusals lemma=revoked_token_is_refused ;;
    accept-expired-token)
      module=access_refusals file=access_refusals lemma=expired_token_is_refused ;;
    accept-ended-session-token)
      module=access_refusals file=access_refusals lemma=ended_is_refused ;;
    allow-long-lifetime) module=access_lifetime file=access_lifetime lemma=allowed_is_within ;;
    extend-granted-token)
      module=access_lifetime file=access_lifetime lemma=recorded_terms_are_kept ;;
    drop-nonce)
      module=identity_claims file=identity_claims lemma=nonce_is_noted_one code=E38 ;;
    forget-noted-nonce)
      module=identity_nonces file=identity_nonces lemma=issued_code_holds_nonce ;;
    return-other-nonce)
      module=identity_nonces file=identity_nonces lemma=accepted_issue_notes_nonce code=E38 ;;
    address-id-token-to-other-client)
      module=identity_claims file=identity_claims lemma=audience_is_granted_client code=E38 ;;
    date-id-token-at-expiry)
      module=identity_claims file=identity_claims lemma=issue_time_is_clock code=E38 ;;
    issue-long-id-token)
      module=identity_claims file=identity_claims lemma=issued_lifetime_is_allowed ;;
    ignore-port-for-web-application)
      module=request_refusals file=request_refusals lemma=web_application_needs_same_port ;;
    redirect-for-unknown-client)
      module=request_refusals file=request_refusals lemma=unknown_client_id_is_refused ;;
    redirect-to-differing-uri)
      module=request_refusals file=request_refusals lemma=differing_uri_is_refused ;;
    register-fragment)
      module=registration_refusals file=registration_refusals lemma=fragment_is_refused ;;
    register-http-outside-loopback)
      module=registration_refusals file=registration_refusals lemma=http_outside_loopback_is_refused ;;
    register-public-client-with-credential)
      module=registration_refusals file=registration_refusals lemma=public_client_cannot_have_secret ;;
    register-public-client-without-pkce)
      module=registration_refusals file=registration_refusals lemma=public_client_cannot_omit_pkce ;;
    register-wildcard)
      module=registration_refusals file=registration_refusals lemma=wildcard_is_refused ;;
    name-session-as-subject)
      module=identity_users file=identity_users lemma=subject_is_bound_user code=E38 ;;
    date-authentication-at-issue)
      module=identity_users file=identity_users lemma=authentication_time_is_bound_one code=E38 ;;
    name-user-as-session)
      module=identity_users file=identity_users lemma=session_is_bound_one code=E38 ;;
    issue-id-token-after-sign-out)
      module=identity_claims file=identity_claims lemma=refused_exchange_issues_no_id_token code=E38 ;;
    reopen-finished-session) module=login_endings file=login_endings lemma=candidate_sound ;;
    forget-finished-session)
      module=browser_ended_sessions file=login_endings lemma=close_keeps ;;
    record-unshown-session)
      module=browser_confirmations file=browser_page_origins lemma=request_is_traced ;;
    change-client-of-login)
      module=browser_login_starts file=login_sign_in_effects lemma=admitted_fits ;;
    bind-code-to-other-session)
      module=browser_bound_users file=login_consent_effects lemma=issued_fits ;;
    use-expired-session) module=login_endings file=login_endings lemma=idle_session_is_nobody ;;
    skip-consent) module=login_codes file=login_codes lemma=unconsented_never_proceeds ;;
    consent-by-other-user)
      module=login_codes file=login_codes lemma=consent_by_other_user_allows_no_code ;;
    consent-from-other-browser)
      module=login_codes file=login_codes lemma=consent_from_other_browser_allows_no_code ;;
    leave-cookie-session) module=login_replacing file=login_replacing lemma=cookie_closed ;;
    leave-earlier-session) module=login_replacing file=login_replacing lemma=first_shaped ;;
    resume-finished-session-sign-in)
      module=login_over file=login_over lemma=finished_session_is_over code=E38 ;;
    resume-missing-session-sign-in)
      module=login_over file=login_over lemma=missing_session_is_over code=E38 ;;
    sign-in-after-session-over) module=login_over file=login_over lemma=sign_in_over ;;
    consent-after-session-over) module=login_over file=login_over lemma=consent_over ;;
    leave-session-at-consent) module=login_consent file=login_consent lemma=consent_answered ;;
    keep-expired-session)
      module=login_replacing file=login_replacing lemma=expired_session_is_not_kept ;;
    forget-spare-session)
      module=login_resend_examples file=login_resend_examples
      lemma=sign_in_sent_twice_after_expiry_keeps_the_spare_session ;;
    accept-none-with-sign-in)
      module=login_codes file=login_codes lemma=none_with_another_demand_conflicts ;;
    ignore-token-user)
      module=ownership_refusals file=ownership_refusals lemma=other_user_bearer_is_refused ;;
    exchange-after-sign-out)
      module=ownership_refusals file=ownership_refusals lemma=finished_session_bearer_is_refused ;;
    trust-unverified-hint)
      module=logout_departures file=logout_departures lemma=unverified_hint_is_refused ;;
    return-without-hint)
      module=logout_departures file=logout_departures lemma=unnamed_never_leaves ;;
    return-to-other-client) module=logout_departures file=logout_departures lemma=named_elsewhere ;;
    skip-logout-question)
      module=logout_answers file=logout_answers lemma=request_closes_no_session ;;
    answer-from-other-browser)
      module=logout_answers file=logout_answers lemma=mismatched_is_stale ;;
    answer-after-expiry) module=logout_answers file=logout_answers lemma=late_is_stale ;;
    end-changed-session) module=logout_answers file=logout_answers lemma=other_session_closes_nothing ;;
    end-session-from-old-page)
      module=logout_answers file=logout_answers lemma=confirming_only_closes_shown ;;
    return-after-cancel) module=logout_answers file=logout_answers lemma=canceled_stays ;;
    accept-attempt-at-limit) module=attempts_numbers file=attempts_numbers lemma=room_is_under ;;
    admit-without-room-for-pair)
      module=attempts_rules file=attempts_rules lemma=admitted_by_rooms ;;
    count-refused-attempt) module=attempts_rules file=attempts_rules lemma=stored_nothing ;;
    keep-count-of-ended-window)
      module=attempts_rules file=attempts_rules lemma=an_ended_window_starts_again code=E38 ;;
    extend-window-on-attempt)
      module=attempts_rules file=attempts_rules lemma=a_running_window_is_kept code=E38 ;;
    return-to-other-round)
      module=attempts_rules file=attempts_rules lemma=a_return_counts_only_in_its_own_window ;;
    return-to-later-window)
      module=attempts_numbers file=attempts_numbers lemma=matched_ends_are_equal ;;
    keep-round-on-right-password)
      module=attempts_rules file=attempts_rules lemma=clearing_opens_a_new_round ;;
    clear-source-on-right-password)
      module=attempts_rules file=attempts_rules lemma=clearing_keeps_the_sources code=E38 ;;
    keep-count-on-right-password | end-window-on-right-password)
      module=attempts_rules file=attempts_rules lemma=clearing_opens_a_new_round ;;
    delay-end-of-cleared-missing-record)
      module=attempts_rules file=attempts_rules
      lemma=clearing_a_pair_without_a_record_stores_an_ended_window ;;
    return-after-window-end | answer-no-return-as-admission)
      module=attempts_rules file=attempts_rules lemma=an_ended_window_takes_nothing_back code=E38 ;;
    delay-end-of-refusal | answer-refusal-as-no-return)
      module=attempts_rules file=attempts_rules
      lemma=a_full_source_is_refused_with_its_end code=E38 ;;
    drop-source-of-admitted-attempt)
      module=attempts_properties file=attempts_properties
      lemma=an_admitted_attempt_writes_both_records ;;
    start-first-window-at-zero)
      module=attempts_properties file=attempts_properties
      lemma=a_first_attempt_of_a_source_starts_its_window code=E38 ;;
    refuse-every-return | open-round-on-return | keep-count-on-return)
      module=attempts_returns file=attempts_returns
      lemma=a_return_in_its_own_window_counts_one_off ;;
    accept-http-after-logout)
      module=registration_post_logout file=registration_post_logout
      lemma=post_logout_http_is_refused ;;
    accept-script-scheme-after-logout)
      module=registration_post_logout file=registration_post_logout
      lemma=post_logout_scheme_without_period_is_refused ;;
    answer-refused-token) module=userinfo_answers file=userinfo_answers lemma=claims_bearer ;;
    name-token-as-userinfo-subject)
      module=userinfo_answers file=userinfo_answers lemma=claims_come_from_bearer ;;
    publish-unaccepted-basic) module=metadata_support file=metadata_support lemma=basic_of_reply ;;
    publish-without-client-authentication)
      module=metadata_rejections file=metadata_rejections lemma=refusing_both_is_rejected code=E38 ;;
    *) fail "$name: no lemma is expected to fail" ;;
  esac
  mkdir "$dir"
  cp -R "$root/spec" "$dir/spec"
  (cd "$dir" && git apply "$patch")
  if diff -r -q "$root/spec" "$dir/spec" >/dev/null; then
    fail "$name changed nothing"
  fi
  mkdir "$dir/check"
  cp "$dir"/spec/*.lyr "$root"/proofs/*.lyr "$dir/check/"
  cp "$root/mutations/spec/$name.lyr" "$dir/check/counterexample.lyr"

  status=0
  (cd "$dir/check" && lyr check --dependent "$module.lyr") >"$log" 2>&1 || status=$?
  cat "$log"
  [ "$status" -eq 1 ] || fail "$name: the proof check exited with $status"
  only_error "$code" "$log" || fail "$name: the proof check failed for another reason"
  line=$(sed -n "s/^$file\.lyr:\([0-9]*\):.*error\[$code\].*/\1/p" "$log" | head -n 1)
  [ -n "$line" ] || fail "$name: the error is outside $file.lyr"
  failed=$(awk -v n="$line" '/^let / { decl = $2 == "{pub}" ? $3 : $2 } NR == n { print decl }' \
    "$dir/check/$file.lyr")
  [ "$failed" = "$lemma" ] || fail "$name: $failed failed instead of $lemma"
  echo "rejected: $name ($failed)"
  (cd "$dir/check" && lyr check --dependent counterexample.lyr) ||
    fail "$name: the counterexample does not check"
  echo "counterexample holds: $name"
done

echo "OK"
