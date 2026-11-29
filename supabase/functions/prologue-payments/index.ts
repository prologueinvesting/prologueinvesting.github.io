import { createPaymentsHandler } from "../_shared/payments.mjs";

Deno.serve(createPaymentsHandler((key: string) => Deno.env.get(key)));
