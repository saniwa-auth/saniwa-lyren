// A message missing in one language fails the type check. The provider has its own in words.lyr.
import type { Language } from "./language.ts";
import { html, type Html } from "./template.ts";

export type Failure = 403 | 404 | 405 | 413 | 414 | 429 | 431 | 500 | 502 | 503;

export type Messages = {
  readonly languageName: string;
  readonly role: string;
  readonly notice: string;
  readonly backToStart: string;

  readonly homeTitle: string;
  readonly homeIntroduction: string;
  readonly homeSteps: readonly [string, string, string];
  readonly startDemo: string;
  readonly startAsAnother: string;
  readonly signedInSkips: string;
  readonly unregisteredTitle: string;
  readonly unregisteredText: string;
  readonly unregisteredLink: string;
  readonly relatedTitle: string;
  readonly documentation: string;
  readonly documentationUrl: string;
  readonly sourceCode: string;

  readonly signedInAs: (name: string) => string;
  readonly signOut: string;
  readonly signedOutTitle: string;
  readonly signedOutText: string;

  readonly resultTitle: string;
  readonly codeReceived: string;
  readonly codeLabel: string;
  readonly secondsLeft: (seconds: number) => string;
  readonly codeExpired: string;
  readonly exchange: string;
  readonly exchangeWrongVerifier: string;
  readonly alreadyExchanged: string;
  readonly providerError: (error: Html) => Html;

  readonly exchangeTitle: string;
  readonly issued: string;
  readonly accessToken: string;
  readonly expiresIn: string;
  readonly seconds: (seconds: number) => string;
  readonly scope: string;
  readonly fullToken: string;
  readonly header: string;
  readonly claims: string;
  readonly signature: string;
  readonly signatureVerified: string;
  readonly signatureNotVerified: string;
  readonly userInfo: string;
  readonly userInfoSubject: string;
  readonly userInfoMissing: string;
  readonly userInfoAccepted: (subject: Html) => Html;
  readonly userInfoRefused: (refusal: Html) => Html;
  readonly userInfoUnavailable: string;
  readonly replay: string;
  readonly replayExplanation: string;

  readonly status: (status: number) => string;
  readonly exchangeRefused: (refusal: Html) => Html;
  readonly wrongVerifier: string;
  readonly codeLost: string;
  readonly unreadable: string;

  readonly replayTitle: string;
  readonly replayRefused: (refusal: Html) => Html;
  readonly replayAccepted: string;
  readonly userInfoAfterReplay: string;
  readonly revoked: string;

  readonly refusedTitle: string;
  readonly unknownAttempt: string;
  readonly invalidResponse: string;
  readonly notPossible: string;
  readonly failures: Readonly<Record<Failure, string>>;
  readonly notCompleted: string;
  readonly retryLater: string;
};

export const messages: Readonly<Record<Language, Messages>> = {
  ja: {
    languageName: "日本語",
    role: "クライアント",
    notice: "評価用のデモです。本番の認証には使用できません。実在する個人の情報を入力しないでください。",
    backToStart: "最初の画面に戻る",

    homeTitle: "Lyren 製 IdP のデモ",
    homeIntroduction:
      "Lyren で実装した OpenID Provider (IdP) と、そのログインを利用するクライアントのデモです。PKCE を使う認可コードフローで動作します。",
    homeSteps: [
      "デモ用のユーザー名とパスワードでログインする",
      "クライアントへの情報の提供を許可する",
      "認可コードを交換し、ID Token を確認する",
    ],
    startDemo: "デモを開始",
    startAsAnother: "別の利用者でログイン",
    signedInSkips: "ログイン中は、ログインと同意の画面を省略します。",
    unregisteredTitle: "登録外の redirect_uri",
    unregisteredText:
      "登録されていない redirect_uri を指定した認可リクエストを送信します。IdP はエラーを表示し、指定された URL へは転送しません。",
    unregisteredLink: "登録外の redirect_uri で送信",
    relatedTitle: "関連情報",
    documentation: "saniwa のドキュメント",
    documentationUrl: "https://saniwa.kosui.me/ja/",
    sourceCode: "ソースコード",

    signedInAs: (name) => `${name} としてログインしています。`,
    signOut: "ログアウト",
    signedOutTitle: "ログアウトの完了",
    signedOutText: "クライアントと IdP からログアウトしました。",

    resultTitle: "認可の結果",
    codeReceived: "IdP から認可コードを受け取りました。クライアントは、まだコードを交換していません。",
    codeLabel: "認可コード",
    secondsLeft: (seconds) =>
      `認可コードの有効期間は、発行から60秒です。この画面を表示した時点の残り時間は約${seconds}秒です。期限切れのコードが拒否されることを確認するには、60秒以上待ってから交換してください。`,
    codeExpired:
      "認可コードの有効期間は、発行から60秒です。このコードは期限が切れています。交換すると、IdP が拒否します。",
    exchange: "コードを交換",
    exchangeWrongVerifier: "誤った code_verifier で交換",
    alreadyExchanged: "このコードは交換済みです。",
    providerError: (error) => html`IdP がエラーを返しました: ${error}`,

    exchangeTitle: "交換の結果",
    issued: "IdP がコードを受け付け、トークンを発行しました。",
    accessToken: "アクセストークン",
    expiresIn: "有効期間",
    seconds: (seconds) => `${seconds}秒`,
    scope: "スコープ",
    fullToken: "ID Token の全文",
    header: "ID Token のヘッダー",
    claims: "ID Token のクレーム",
    signature: "署名の検証",
    signatureVerified: "成功",
    signatureNotVerified: "失敗",
    userInfo: "UserInfo",
    userInfoSubject: "UserInfo の sub",
    userInfoMissing: "取得失敗",
    userInfoAccepted: (subject) => html`IdP がアクセストークンを受け付けました。sub: ${subject}`,
    userInfoRefused: (refusal) => html`IdP がアクセストークンを拒否しました: ${refusal}`,
    userInfoUnavailable: "UserInfo の結果を取得できませんでした。",
    replay: "使用済みのコードを再送",
    replayExplanation:
      "同じコードを再送すると、IdP は要求を拒否し、このコードで発行したアクセストークンを失効させます。",

    status: (status) => `ステータス ${status}`,
    exchangeRefused: (refusal) => html`IdP が交換を拒否しました: ${refusal}`,
    wrongVerifier: "code_verifier が一致しないため拒否されました。この要求では、コードは使用済みになりません。",
    codeLost:
      "コードの期限が切れているか、コードが既に使用されているか、ログアウトで失効しています。ボタンを2回押した場合も、2回目の要求は使用済みのコードの再送になります。使用済みのコードが再送されると、IdP はそのコードで発行したアクセストークンを失効させます。",
    unreadable:
      "IdP の応答を確認できませんでした。コードは使用済みになっている可能性があります。最初からやり直してください。",

    replayTitle: "再送の結果",
    replayRefused: (refusal) => html`IdP が使用済みのコードを拒否しました: ${refusal}`,
    replayAccepted: "IdP が使用済みのコードを受け付けました。",
    userInfoAfterReplay: "再送後の UserInfo",
    revoked: "最初の交換で発行されたアクセストークンは、失効したか、期限が切れています。",

    refusedTitle: "リクエストの拒否",
    unknownAttempt: "この試行は、このブラウザで開始されていないか、期限が切れています。",
    invalidResponse: "認可の応答が正しくありません。",
    notPossible: "この操作は、現在の状態では実行できません。",
    failures: {
      403: "アクセスの拒否",
      404: "ページが見つかりません",
      405: "許可されていないメソッド",
      413: "リクエストのサイズの超過",
      414: "URL の長さの超過",
      429: "リクエストの超過",
      431: "ヘッダーのサイズの超過",
      500: "サーバーのエラー",
      502: "IdP の応答のエラー",
      503: "利用の一時停止",
    },
    notCompleted: "要求を完了できませんでした。",
    retryLater: "1分ほど待ってから、もう一度お試しください。",
  },
  en: {
    languageName: "English",
    role: "Client",
    notice:
      "This is a demo for evaluation. It cannot be used for real authentication. Do not enter information about real people.",
    backToStart: "Back to the start",

    homeTitle: "Demo of an IdP written in Lyren",
    homeIntroduction:
      "This is a demo of an OpenID Provider (IdP) written in Lyren and a client that uses its sign-in. It runs the authorization code flow with PKCE.",
    homeSteps: [
      "Sign in with the user name and password of a demo user",
      "Allow the client to receive information",
      "Exchange the authorization code and check the ID Token",
    ],
    startDemo: "Start the demo",
    startAsAnother: "Sign in as another user",
    signedInSkips: "While you are signed in, the sign-in and consent screens are skipped.",
    unregisteredTitle: "Unregistered redirect_uri",
    unregisteredText:
      "This sends an authorization request with a redirect_uri that is not registered. The IdP shows an error and does not redirect to that URL.",
    unregisteredLink: "Send with an unregistered redirect_uri",
    relatedTitle: "Related information",
    documentation: "saniwa documentation",
    documentationUrl: "https://saniwa.kosui.me/",
    sourceCode: "Source code",

    signedInAs: (name) => `You are signed in as ${name}.`,
    signOut: "Sign out",
    signedOutTitle: "Signed out",
    signedOutText: "You are signed out of the client and the IdP.",

    resultTitle: "Authorization result",
    codeReceived: "The client received an authorization code from the IdP. It has not exchanged the code yet.",
    codeLabel: "Authorization code",
    secondsLeft: (seconds) =>
      `An authorization code is valid for 60 seconds after it is issued. About ${seconds} seconds were left when this page was shown. To confirm that an expired code is refused, wait at least 60 seconds and then exchange it.`,
    codeExpired:
      "An authorization code is valid for 60 seconds after it is issued. This code has expired. The IdP will refuse to exchange it.",
    exchange: "Exchange the code",
    exchangeWrongVerifier: "Exchange with a wrong code_verifier",
    alreadyExchanged: "This code has already been exchanged.",
    providerError: (error) => html`The IdP returned an error: ${error}`,

    exchangeTitle: "Exchange result",
    issued: "The IdP accepted the code and issued tokens.",
    accessToken: "Access token",
    expiresIn: "Expires in",
    seconds: (seconds) => `${seconds} seconds`,
    scope: "Scope",
    fullToken: "Full ID Token",
    header: "ID Token header",
    claims: "ID Token claims",
    signature: "Signature verification",
    signatureVerified: "Succeeded",
    signatureNotVerified: "Failed",
    userInfo: "UserInfo",
    userInfoSubject: "UserInfo sub",
    userInfoMissing: "Unavailable",
    userInfoAccepted: (subject) => html`The IdP accepted the access token. sub: ${subject}`,
    userInfoRefused: (refusal) => html`The IdP refused the access token: ${refusal}`,
    userInfoUnavailable: "The UserInfo result could not be obtained.",
    replay: "Send the used code again",
    replayExplanation:
      "When the same code is sent again, the IdP refuses the request and revokes the access token issued for the code.",

    status: (status) => `status ${status}`,
    exchangeRefused: (refusal) => html`The IdP refused the exchange: ${refusal}`,
    wrongVerifier: "It was refused because the code_verifier does not match. This request does not use up the code.",
    codeLost:
      "The code has expired, has already been used, or was revoked by a sign-out. If the button was pressed twice, the second request also sends a used code. When a used code is sent again, the IdP revokes the access token issued for the code.",
    unreadable:
      "The IdP's response could not be confirmed. The code may already have been used. Start again from the beginning.",

    replayTitle: "Replay result",
    replayRefused: (refusal) => html`The IdP refused the used code: ${refusal}`,
    replayAccepted: "The IdP accepted the used code.",
    userInfoAfterReplay: "UserInfo after the replay",
    revoked: "The access token issued by the first exchange has been revoked or has expired.",

    refusedTitle: "Request refused",
    unknownAttempt: "This attempt was not started in this browser or has expired.",
    invalidResponse: "The authorization response is not valid.",
    notPossible: "This operation cannot be run in the current state.",
    failures: {
      403: "Forbidden",
      404: "Page not found",
      405: "Method not allowed",
      413: "Request too large",
      414: "Address too long",
      429: "Too many requests",
      431: "Headers too large",
      500: "Server error",
      502: "IdP error",
      503: "Service unavailable",
    },
    notCompleted: "The request was not completed.",
    retryLater: "Wait about a minute and try again.",
  },
};
