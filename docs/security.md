# Security (Northwind Cloud, fictional sample docs)

## Two-factor authentication
Admins can require two-factor authentication for all members under Settings > Security. Supported methods are authenticator apps and hardware security keys. SMS codes are not supported.

## Data encryption
Data is encrypted in transit with TLS 1.3 and at rest with AES-256.

## Data retention
Deleted projects are kept in the trash for 14 days before permanent deletion. Backups are kept for 35 days.

## Single sign-on
Single sign-on through SAML 2.0 is available on the Team plan only.
