import { createWebhookHandler } from "../_shared/payments.mjs";

Deno.serve(createWebhookHandler((key: string) => Deno.env.get(key)));
