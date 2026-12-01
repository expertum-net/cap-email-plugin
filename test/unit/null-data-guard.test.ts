import cds from "@sap/cds";
import EmailService from "../../lib/basic.js";
import { parseCondition } from "../../lib/condition.js";
import { EMAIL_DEFAULTS, type EmailAnnotationConfig, type EmailPayload } from "../../lib/types.js";

const config = (overrides: Partial<EmailAnnotationConfig> = {}): EmailAnnotationConfig => ({
  ...EMAIL_DEFAULTS,
  enabled: true,
  template: "Orders",
  ...overrides,
});

type AfterHandler = (results: unknown, req: cds.Request) => Promise<void>;

// Shape of a generic CREATE result since cds 10: generated keys only.
const KEYS_ONLY_RESULT = [{ ID: "1" }];
// Shape of a generic UPDATE result since cds 10: always empty.
const EMPTY_RESULT: unknown[] = [];

class TrackingEmailService extends EmailService {
  sendEmailCalls: EmailPayload[] = [];

  async sendEmail(payload: EmailPayload): Promise<void> {
    this.sendEmailCalls.push(payload);
  }
}

function captureAfterHandler(
  service: TrackingEmailService,
  entityConfig?: Partial<EmailAnnotationConfig>,
): AfterHandler {
  let captured: AfterHandler | undefined;

  const fakeSrv = {
    after: (_event: string, _entity: string, handler: AfterHandler) => {
      captured = handler;
    },
  } as unknown as cds.ApplicationService;

  const fakeEntity = {
    name: "TestEntity",
    keys: { ID: {} },
  } as unknown as cds.linked.classes.entity;

  service.registerHandlers(fakeSrv, fakeEntity, config(entityConfig));
  return captured!;
}

function fakeRequest(data: unknown): cds.Request {
  return {
    data,
    user: { id: "test@example.com", attr: {} },
  } as unknown as cds.Request;
}

describe("null/undefined data guard in handler loop", () => {
  let service: TrackingEmailService;

  beforeEach(() => {
    service = Object.create(TrackingEmailService.prototype) as TrackingEmailService;
    service.sendEmailCalls = [];
  });

  it("skips null data without crashing", async () => {
    const handler = captureAfterHandler(service);
    await handler(EMPTY_RESULT, fakeRequest(null));
    expect(service.sendEmailCalls).toHaveLength(0);
  });

  it("skips undefined data without crashing", async () => {
    const handler = captureAfterHandler(service);
    await handler(EMPTY_RESULT, fakeRequest(undefined));
    expect(service.sendEmailCalls).toHaveLength(0);
  });

  it("skips non-object data (string) without crashing", async () => {
    const handler = captureAfterHandler(service);
    await handler(EMPTY_RESULT, fakeRequest("not-an-object"));
    expect(service.sendEmailCalls).toHaveLength(0);
  });

  it("skips non-object data (number) without crashing", async () => {
    const handler = captureAfterHandler(service);
    await handler(EMPTY_RESULT, fakeRequest(42));
    expect(service.sendEmailCalls).toHaveLength(0);
  });

  it("skips null entries in an array", async () => {
    const handler = captureAfterHandler(service);
    await handler(EMPTY_RESULT, fakeRequest([null, undefined]));
    expect(service.sendEmailCalls).toHaveLength(0);
  });

  it("processes valid object data normally", async () => {
    const handler = captureAfterHandler(service);
    await handler(KEYS_ONLY_RESULT, fakeRequest({ ID: "1", orderNumber: "ORD-001" }));
    expect(service.sendEmailCalls).toHaveLength(1);
  });

  it("processes valid entries and skips null in mixed array", async () => {
    const handler = captureAfterHandler(service);
    await handler(EMPTY_RESULT, fakeRequest([{ ID: "1" }, null, { ID: "2" }]));
    expect(service.sendEmailCalls).toHaveLength(2);
  });
});

describe("row source of the after handler", () => {
  let service: TrackingEmailService;

  beforeEach(() => {
    service = Object.create(TrackingEmailService.prototype) as TrackingEmailService;
    service.sendEmailCalls = [];
  });

  it("reads the row from req.data when the result only holds generated keys (cds 10 CREATE)", async () => {
    const handler = captureAfterHandler(service, {
      recipientField: "contactEmail",
      subject: "Order {{orderNumber}}",
    });

    await handler(KEYS_ONLY_RESULT, fakeRequest({ ID: "1", orderNumber: "ORD-001", contactEmail: "bob@example.com" }));

    expect(service.sendEmailCalls).toHaveLength(1);
    expect(service.sendEmailCalls[0]).toMatchObject({
      to: ["bob@example.com"],
      subject: "Order ORD-001",
      entityKey: "1",
    });
  });

  it("reads the row from req.data when the result is empty (cds 10 UPDATE)", async () => {
    const handler = captureAfterHandler(service, {
      recipientField: "contactEmail",
      subject: "Order {{orderNumber}}",
    });

    await handler(EMPTY_RESULT, fakeRequest({ ID: "1", orderNumber: "ORD-002", contactEmail: "bob@example.com" }));

    expect(service.sendEmailCalls).toHaveLength(1);
    expect(service.sendEmailCalls[0].subject).toBe("Order ORD-002");
  });

  it("sends one email per entry for a multi-entry req.data", async () => {
    const handler = captureAfterHandler(service, { subject: "Order {{orderNumber}}" });

    await handler(
      [{ ID: "1" }, { ID: "2" }],
      fakeRequest([
        { ID: "1", orderNumber: "ORD-001" },
        { ID: "2", orderNumber: "ORD-002" },
      ]),
    );

    expect(service.sendEmailCalls.map((call) => call.subject)).toEqual(["Order ORD-001", "Order ORD-002"]);
  });

  it("evaluates the condition against req.data, not against the keys only result", async () => {
    const condition = "status != 'DRAFT'";
    const handler = captureAfterHandler(service, { condition, conditionAst: parseCondition(condition) });

    await handler(KEYS_ONLY_RESULT, fakeRequest({ ID: "1", status: "DRAFT" }));

    expect(service.sendEmailCalls).toHaveLength(0);
  });
});
