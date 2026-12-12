# Security

## Reporting a vulnerability

Please report it privately, not in a public issue: open the repository's **Security** tab
and choose **Report a vulnerability**.

Say what is affected, how to reproduce it and what an attacker gains. Never include real
tokens, passwords or webhook URLs.

This is a small volunteer project. Expect an answer within a couple of weeks.

## Supported versions

Only the latest release, or `main` until the first release.

## What matters most here

Each deployment holds its owner's social network credentials, so the most useful reports
concern:

- signing in or creating an account on someone else's deployment;
- using the MCP endpoint or OAuth flow without the owner's consent;
- reading stored credentials;
- making the server fetch addresses it should not (`upload_media`).

If you run your own copy: create the owner account immediately after the first deploy,
keep `CREDENTIALS_KEY` private and backed up, and keep your copy up to date.
