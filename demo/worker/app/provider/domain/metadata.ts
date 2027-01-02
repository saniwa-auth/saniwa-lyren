import { demoClient } from "./registration.ts";
import {
  metadataOf,
  type BasicSupport,
  type ClientKind,
  type MetadataReply,
  type PublicClientSupport,
} from "./rules.ts";

const basicSupport: BasicSupport = "basic_accepted";

const publicClients: Readonly<Record<ClientKind, PublicClientSupport>> = {
  confidential: "public_clients_refused",
  public: "public_clients_accepted",
};

export const publishedMetadata = (): MetadataReply => metadataOf(basicSupport, publicClients[demoClient.kind]);
