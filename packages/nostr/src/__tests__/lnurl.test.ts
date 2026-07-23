import { describe, it, expect, vi } from "vitest";
import {
  parseLightningAddress,
  getLnurlPayEndpoint,
  fetchLnurlPayMetadata,
  parsePaymentHashFromBolt11,
  fetchLnurlInvoice,
} from "../lnurl";

describe("LNURL-pay utilities", () => {
  it("parses valid lightning address", () => {
    const parsed = parseLightningAddress("delirehberi@emre.xyz");
    expect(parsed).toEqual({ username: "delirehberi", domain: "emre.xyz" });
  });

  it("throws error for invalid lightning address", () => {
    expect(() => parseLightningAddress("invalid_address")).toThrow();
  });

  it("builds LNURL pay endpoint URL", () => {
    const url = getLnurlPayEndpoint("delirehberi@emre.xyz");
    expect(url).toBe("https://emre.xyz/.well-known/lnurlp/delirehberi");
  });

  it("fetches LNURL pay metadata", async () => {
    const mockMetadata = {
      callback: "https://getalby.com/lnurlp/fallingwhimsy946296/callback",
      minSendable: 1000,
      maxSendable: 10000000000,
      metadata: '[["text/plain","Sats for test"]]',
    };

    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => mockMetadata,
    });

    const metadata = await fetchLnurlPayMetadata(
      "delirehberi@emre.xyz",
      mockFetch as unknown as typeof fetch,
    );

    expect(metadata.callback).toBe(mockMetadata.callback);
    expect(metadata.minSendable).toBe(1000);
  });

  it("parses payment hash from valid BOLT-11 string", () => {
    const mockBolt11 =
      "lnbc10u1p4xzlzvhp50pqevnxfqtsyxtgr49t578w3cxrspwz7vlsht6gw3lyrp76w0tcsnp4qwvhqe4nkktz7wna2wk5xfctvw9y8s7sv0jl3r5u3ykh87lu76wt5pp5dj2456kkqssvr2mkv93u0pyghdvdj8yl8jwsw0ae72usqy7ydw9qsp5ux27wa3eu2r2z8qqpj97k6z3q7jq6n6u6ce5rhwl0rufcnk6udls9qyysgqcqzp2xqyz5vqrzjqw9fu4j39mycmg440ztkraa03u5qhtuc5zfgydsv6ml38qd4azymlapyqqqqqqqnwyqqqqlgqqqq86qqjqzjf29q4w0vyhva0chj6fdfjhc6rq40g762slh5ed47dchw5kryxhxxl7h5r2kucneecq4nzag9dtn9xf2g3g3u339k7nfcxw4q7ls0gp6lz2u7";
    const paymentHash = parsePaymentHashFromBolt11(mockBolt11);
    expect(paymentHash).toBe(
      "6c955a6ad60420c1ab766163c78488bb58d91c9f3c9d073fb9f2b90013c46b8a",
    );
  });

  it("fetches LNURL metadata and invoice via mocked fetch", async () => {
    const mockMetadata = {
      callback: "https://getalby.com/lnurlp/fallingwhimsy946296/callback",
      minSendable: 1000,
      maxSendable: 10000000000,
      metadata: '[["text/plain","Sats for test"]]',
    };

    const mockInvoiceResponse = {
      pr: "lnbc10u1p4xzlzvhp50pqevnxfqtsyxtgr49t578w3cxrspwz7vlsht6gw3lyrp76w0tcsnp4qwvhqe4nkktz7wna2wk5xfctvw9y8s7sv0jl3r5u3ykh87lu76wt5pp5dj2456kkqssvr2mkv93u0pyghdvdj8yl8jwsw0ae72usqy7ydw9qsp5ux27wa3eu2r2z8qqpj97k6z3q7jq6n6u6ce5rhwl0rufcnk6udls9qyysgqcqzp2xqyz5vqrzjqw9fu4j39mycmg440ztkraa03u5qhtuc5zfgydsv6ml38qd4azymlapyqqqqqqqnwyqqqqlgqqqq86qqjqzjf29q4w0vyhva0chj6fdfjhc6rq40g762slh5ed47dchw5kryxhxxl7h5r2kucneecq4nzag9dtn9xf2g3g3u339k7nfcxw4q7ls0gp6lz2u7",
      verify: "https://getalby.com/lnurlp/fallingwhimsy946296/verify/123",
      status: "OK",
    };

    const mockFetch = vi
      .fn()
      .mockImplementationOnce(
        async (): Promise<{ ok: boolean; json: () => Promise<unknown> }> => ({
          ok: true,
          json: async (): Promise<unknown> => mockMetadata,
        }),
      )
      .mockImplementationOnce(
        async (): Promise<{ ok: boolean; json: () => Promise<unknown> }> => ({
          ok: true,
          json: async (): Promise<unknown> => mockInvoiceResponse,
        }),
      );

    const result = await fetchLnurlInvoice(
      "delirehberi@emre.xyz",
      1000,
      undefined,
      mockFetch as unknown as typeof fetch,
    );

    expect(mockFetch).toHaveBeenCalledTimes(2);
    expect(result.pr).toBe(mockInvoiceResponse.pr);
    expect(result.verify).toBe(mockInvoiceResponse.verify);
    expect(result.paymentHash).toBe(
      "6c955a6ad60420c1ab766163c78488bb58d91c9f3c9d073fb9f2b90013c46b8a",
    );
  });
});
