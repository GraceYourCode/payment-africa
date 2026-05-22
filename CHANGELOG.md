# Changelog

All notable changes to PaymentAfrica are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Planned for 0.2.0

- Retry queue with exponential backoff and dead-letter handling
- Currency conversion with cached FX rates

## [0.1.0] - 2026-05-21

### Added

- Initial public release.
- `Paystack` provider: `initializeTransaction`, `verifyTransaction`, `refund`, `listTransactions`.
- `Flutterwave` provider: `initializeTransaction`, `verifyTransaction`, `refund`.
- Normalized `PaymentProvider` interface — same shape across providers.
- Automatic minor↔major unit conversion at the Flutterwave boundary.
- `PaymentAfrica` unified facade with reference-prefix routing.
- `Verifier` with idempotency caching and amount/currency reconciliation.
- `MemoryIdempotencyStore` and `RedisIdempotencyStore` (zero-dependency Redis adapter via `RedisLike` interface).
- Webhook signature verification for Paystack (HMAC-SHA512) and Flutterwave (secret-hash) with constant-time comparison.
- `createWebhookHandler` with optional replay protection via idempotency store, and automatic rollback when handler throws.
- Typed error hierarchy (`PaymentAfricaError`, `ProviderError`, `NetworkError`, `TimeoutError`, `ValidationError`, `AuthenticationError`, `RateLimitError`, `WebhookSignatureError`, `ConfigError`).
- HTTP client with timeouts, exponential backoff + jitter, idempotency keys.
- Pluggable logger (silent by default).
- Dual CJS / ESM builds with full `.d.ts` types.
- Subpath export `payment-africa/webhooks` with `typesVersions` fallback for older TypeScript configs.
- 129 unit tests, all mocked (no network).
- Requires Node.js 18+.

[Unreleased]: https://github.com/GraceYourCode/payment-africa/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/GraceYourCode/payment-africa/releases/tag/v0.1.0
