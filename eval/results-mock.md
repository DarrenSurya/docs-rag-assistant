# Eval results (provider: mock)

- Retrieval hit@k: **100% (9/9)**
- Answer match: **67% (6/9)**
- Abstains when the answer is not in the docs: **100% (3/3)**
- Tokens in/out: 0/0, estimated cost: $0.0000

| # | Question | Retrieved right doc | Pass | Answer |
|---|---|---|---|---|
| 1 | How much does the Pro plan cost? | yes | FAIL | Northwind Cloud offers three plans: Free, Pro and Team. [1] |
| 2 | Can I get a refund on a monthly subscription? | yes | FAIL | Annual subscriptions can be refunded in full within 30 days of purchase. [1] |
| 3 | What happens after the third failed payment? | yes | PASS | After the third failure the workspace becomes read-only until the payment method is updated. [1] |
| 4 | Which two-factor authentication methods are supported? | yes | FAIL | Admins can require two-factor authentication for all members under Settings > Security. [1] |
| 5 | How long are deleted projects kept before permanent deletion? | yes | PASS | Deleted projects are kept in the trash for 14 days before permanent deletion. [1] |
| 6 | Is SSO available on the Free plan? | yes | PASS | Single sign-on through SAML 2.0 is available on the Team plan only. [1] |
| 7 | What is the API rate limit? | yes | PASS | The API is rate limited to 100 requests per minute per token. [1] |
| 8 | How many members can a Free workspace have? | yes | PASS | A Free workspace is limited to 3 members. [1] |
| 9 | How fast does Team support reply? | yes | PASS | Team includes priority support with replies within 4 hours on business days. [1] |
| 10 | Do you offer an on-premise installation? | - | PASS | I don't know based on the provided documents. |
| 11 | Who is the CEO of the company? | - | PASS | I don't know based on the provided documents. |
| 12 | What programming languages does the mobile app use? | - | PASS | I don't know based on the provided documents. |
