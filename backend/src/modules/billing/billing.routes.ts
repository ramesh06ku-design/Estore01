import { Router, type Request } from "express";
import { asyncHandler } from "../../common/utils/async-handler.js";
import {
  authenticate,
  requireRole,
  requireTenantRole,
} from "../auth/auth.middleware.js";
import { billingService } from "./billing.service.js";
import {
  adjustmentSchema,
  assessmentPageSchema,
  billingAccountPageSchema,
  commissionPolicySchema,
  dailyPolicySchema,
  idSchema,
  invoiceGenerateSchema,
  invoicePageSchema,
  ledgerPageSchema,
  pageSchema,
  planPageSchema,
  paymentConfirmSchema,
  paymentPageSchema,
  planCreateSchema,
  planPatchSchema,
  subscriptionActionSchema,
  subscriptionAssignSchema,
  subscriptionPageSchema,
} from "./billing.validation.js";

const audit = (req: Request) => ({ requestId: req.requestId, actor: req.auth });
const paging = (query: Request["query"]) => {
  const value = pageSchema.parse(query);
  return value.cursor
    ? { limit: value.limit, cursor: value.cursor }
    : { limit: value.limit };
};

export const platformBillingRouter = Router();
platformBillingRouter.use(authenticate, requireRole("super_admin"));
platformBillingRouter.get("/overview", asyncHandler(async (_req, res) => res.json({ success: true, data: await billingService.platformOverview() })));
platformBillingRouter.get("/accounts", asyncHandler(async (req, res) => res.json({ success: true, data: await billingService.accounts(billingAccountPageSchema.parse(req.query)) })));
platformBillingRouter.get("/accounts/:shopId", asyncHandler(async (req, res) => res.json({ success: true, data: await billingService.account(idSchema.parse(req.params.shopId)) })));
platformBillingRouter.get(
  "/plans",
  asyncHandler(async (req, res) =>
    res.json({
      success: true,
      data: await billingService.plans(planPageSchema.parse(req.query)),
    }),
  ),
);
platformBillingRouter.get(
  "/plans/:id",
  asyncHandler(async (req, res) => res.json({ success: true, data: await billingService.plan(idSchema.parse(req.params.id)) })),
);
platformBillingRouter.post(
  "/plans",
  asyncHandler(async (req, res) =>
    res
      .status(201)
      .json({
        success: true,
        data: await billingService.createPlan(
          planCreateSchema.parse(req.body),
          req.auth!,
          audit(req),
        ),
      }),
  ),
);
platformBillingRouter.patch(
  "/plans/:id",
  asyncHandler(async (req, res) =>
    res.json({
      success: true,
      data: await billingService.updatePlan(
        idSchema.parse(req.params.id),
        planPatchSchema.parse(req.body),
        req.auth!,
        audit(req),
      ),
    }),
  ),
);
platformBillingRouter.post(
  "/plans/:id/publish",
  asyncHandler(async (req, res) =>
    res.json({
      success: true,
      data: await billingService.publishPlan(
        idSchema.parse(req.params.id),
        req.auth!,
        audit(req),
      ),
    }),
  ),
);
platformBillingRouter.post(
  "/plans/:id/retire",
  asyncHandler(async (req, res) =>
    res.json({
      success: true,
      data: await billingService.retirePlan(
        idSchema.parse(req.params.id),
        req.auth!,
        audit(req),
      ),
    }),
  ),
);
platformBillingRouter.post(
  "/subscriptions",
  asyncHandler(async (req, res) => {
    const value = subscriptionAssignSchema.parse(req.body);
    const input = value.renewsAt
      ? { ...value, renewsAt: value.renewsAt }
      : {
          shopId: value.shopId,
          planVersionId: value.planVersionId,
          startsAt: value.startsAt,
        };
    res
      .status(201)
      .json({
        success: true,
        data: await billingService.assignSubscription(
          input,
          req.auth!,
          audit(req),
        ),
      });
  }),
);
platformBillingRouter.get(
  "/subscriptions",
  asyncHandler(async (req, res) => res.json({ success: true, data: await billingService.subscriptionDirectory(subscriptionPageSchema.parse(req.query)) })),
);
platformBillingRouter.get(
  "/subscriptions/by-id/:id",
  asyncHandler(async (req, res) => res.json({ success: true, data: await billingService.subscription(idSchema.parse(req.params.id)) })),
);
platformBillingRouter.get(
  "/subscriptions/:shopId",
  asyncHandler(async (req, res) =>
    res.json({
      success: true,
      data: await billingService.subscriptions(
        idSchema.parse(req.params.shopId),
        paging(req.query),
      ),
    }),
  ),
);
platformBillingRouter.post(
  "/subscriptions/:id/actions",
  asyncHandler(async (req, res) => {
    const value = subscriptionActionSchema.parse(req.body);
    const input = {
      action: value.action,
      reason: value.reason,
      ...(value.planVersionId ? { planVersionId: value.planVersionId } : {}),
      ...(value.effectiveAt ? { effectiveAt: value.effectiveAt } : {}),
    };
    res.json({
      success: true,
      data: await billingService.subscriptionAction(
        idSchema.parse(req.params.id),
        input,
        req.auth!,
        audit(req),
      ),
    });
  }),
);
platformBillingRouter.post(
  "/policies/daily-fees",
  asyncHandler(async (req, res) =>
    res
      .status(201)
      .json({
        success: true,
        data: await billingService.configureDaily(
          dailyPolicySchema.parse(req.body),
          req.auth!,
          audit(req),
        ),
      }),
  ),
);
platformBillingRouter.post(
  "/policies/commissions",
  asyncHandler(async (req, res) =>
    res
      .status(201)
      .json({
        success: true,
        data: await billingService.configureCommission(
          commissionPolicySchema.parse(req.body),
          req.auth!,
          audit(req),
        ),
      }),
  ),
);
platformBillingRouter.post(
  "/adjustments",
  asyncHandler(async (req, res) =>
    res
      .status(201)
      .json({
        success: true,
        data: await billingService.postAdjustment(
          adjustmentSchema.parse(req.body),
          req.auth!,
          audit(req),
        ),
      }),
  ),
);
platformBillingRouter.get(
  "/ledger",
  asyncHandler(async (req, res) => res.json({ success: true, data: await billingService.ledgerDirectory(ledgerPageSchema.parse(req.query)) })),
);
platformBillingRouter.get(
  "/ledger/:shopId",
  asyncHandler(async (req, res) =>
    res.json({
      success: true,
      data: await billingService.ledger(
        idSchema.parse(req.params.shopId),
        paging(req.query),
      ),
    }),
  ),
);
platformBillingRouter.post(
  "/invoices",
  asyncHandler(async (req, res) =>
    res
      .status(201)
      .json({
        success: true,
        data: await billingService.generateInvoice(
          invoiceGenerateSchema.parse(req.body),
          req.auth!,
          audit(req),
        ),
      }),
  ),
);
platformBillingRouter.get(
  "/invoices",
  asyncHandler(async (req, res) => res.json({ success: true, data: await billingService.invoiceDirectory(invoicePageSchema.parse(req.query)) })),
);
platformBillingRouter.get(
  "/invoices/by-id/:id",
  asyncHandler(async (req, res) => res.json({ success: true, data: await billingService.invoice(idSchema.parse(req.params.id)) })),
);
platformBillingRouter.get(
  "/invoices/:shopId",
  asyncHandler(async (req, res) =>
    res.json({
      success: true,
      data: await billingService.invoices(
        idSchema.parse(req.params.shopId),
        paging(req.query),
      ),
    }),
  ),
);
platformBillingRouter.get("/assessments/daily-fees", asyncHandler(async (req, res) => res.json({ success: true, data: await billingService.dailyFeeDirectory(assessmentPageSchema.parse(req.query)) })));
platformBillingRouter.get("/assessments/commissions", asyncHandler(async (req, res) => res.json({ success: true, data: await billingService.commissionDirectory(assessmentPageSchema.parse(req.query)) })));
platformBillingRouter.get("/payments", asyncHandler(async (req, res) => res.json({ success: true, data: await billingService.paymentDirectory(paymentPageSchema.parse(req.query)) })));
platformBillingRouter.post(
  "/payments/confirm",
  asyncHandler(async (req, res) =>
    res
      .status(201)
      .json({
        success: true,
        data: await billingService.confirmPayment(
          paymentConfirmSchema.parse(req.body),
          req.auth!,
          audit(req),
        ),
      }),
  ),
);

export const tenantBillingRouter = Router();
tenantBillingRouter.use(
  authenticate,
  requireTenantRole("shop_owner", "shop_admin"),
);
tenantBillingRouter.get(
  "/overview",
  asyncHandler(async (req, res) =>
    res.json({
      success: true,
      data: await billingService.overview(req.tenant!.shopId),
    }),
  ),
);
tenantBillingRouter.get(
  "/ledger",
  asyncHandler(async (req, res) =>
    res.json({
      success: true,
      data: await billingService.ledger(req.tenant!.shopId, paging(req.query)),
    }),
  ),
);
tenantBillingRouter.get(
  "/invoices",
  asyncHandler(async (req, res) =>
    res.json({
      success: true,
      data: await billingService.invoices(
        req.tenant!.shopId,
        paging(req.query),
      ),
    }),
  ),
);
