import { createFileRoute, redirect } from "@tanstack/react-router";

// Legacy product handles are redirected into the canonical SKU route.
// This prevents a second direct-to-Edge-Function Paystack path from bypassing
// the store's order, webhook, referral and fulfillment contract.
export const Route = createFileRoute("/product/$handle")({
  beforeLoad: ({ params }) => {
    throw redirect({
      to: "/products/$slug",
      params: { slug: params.handle },
      replace: true,
    });
  },
  component: () => null,
});
