import cds from "@sap/cds";
import type { ConditionAst } from "./condition.js";
import type { EmailLog } from "./entities.js";

export interface EmailPayload {
  from: string;
  to: string[];
  cc?: string[];
  bcc?: string[];
  subject: string;
  body: string;
  entityName: string;
  entityKey: string;
  saveToSentItems: boolean;
}

export interface IEmailProvider extends cds.Service {
  dispatchEmail(payload: EmailPayload): Promise<void>;
}

export interface IEmailService extends IEmailProvider {
  registerHandlers(srv: cds.ApplicationService, entity: cds.linked.classes.entity, config: EmailAnnotationConfig): void;
  sendEmail(payload: EmailPayload): Promise<void>;
  logEmail(entry: EmailLog): Promise<void>;
}

export interface GraphRecipient {
  emailAddress: { address: string };
}

export interface GraphPayload {
  message: {
    subject: string;
    body: { contentType: "HTML"; content: string };
    toRecipients: GraphRecipient[];
    ccRecipients?: GraphRecipient[];
    bccRecipients?: GraphRecipient[];
    importance: "normal";
  };
  saveToSentItems: boolean;
}

export interface GraphMailOptions {
  credentials: Record<string, unknown>;
  destination: string;
  email: { from: string };
  retryAttempts?: number;
  maxRetryDelay?: number;
}

export interface IGraphMailService extends IEmailProvider {
  buildGraphPayload(payload: EmailPayload): GraphPayload;
  formatGraphRecipients(recipients: string[]): GraphRecipient[];
  sendWithRetry(from: string, payload: GraphPayload, attempt?: number): Promise<void>;
}

export interface EmailAnnotationConfig {
  enabled: boolean;
  template: string;
  trigger: string[];
  condition: string | undefined;
  /** Parsed condition AST, cached at startup to avoid re-parsing on every event. */
  conditionAst?: ConditionAst;
  recipient: string[] | undefined;
  recipientField: string | undefined;
  cc: string[] | undefined;
  ccField: string | undefined;
  bcc: string[] | undefined;
  bccField: string | undefined;
  subject: string | undefined;
  rollback: boolean;
  saveToSentItems: boolean;
}

export const EMAIL_DEFAULTS: EmailAnnotationConfig = {
  enabled: false,
  template: "{EntityName}",
  trigger: ["INSERT"],
  condition: undefined,
  recipient: undefined,
  recipientField: undefined,
  cc: undefined,
  ccField: undefined,
  bcc: undefined,
  bccField: undefined,
  subject: undefined,
  rollback: false,
  saveToSentItems: true,
};
