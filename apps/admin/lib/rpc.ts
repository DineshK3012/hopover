
/** An error from a database function: its code (e.g. "voucher_redeemed") and the words to show. */
export class RpcError extends Error { constructor(public code: string, message: string) { super(message); } }

/** One way to call database functions for both the console and the counter, each with its own client and wording. */
/** Any Supabase client: only its rpc() is used, whatever schema it's set to. */
type Rpc = { rpc: (fn: string, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string } | null }> };
export const makeCall = (client: Rpc, messages: Record<string, string>) =>
  async function call<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
    const { data, error } = await client.rpc(fn, args);
    if (error) throw new RpcError(error.message, messages[error.message] ?? 'Something went wrong. Try again.');
    return data as T;
  };
