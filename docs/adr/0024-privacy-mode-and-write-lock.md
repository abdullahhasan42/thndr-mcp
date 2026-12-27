# 0024. Privacy mode and write lock

- Status: Accepted
- Date: 2026-12-20

## Context

thndr-mcp gives an AI agent the same session a person has in ThndrX. Some people want the agent to read market data
without seeing their cash, positions or orders, and some run it unattended, where nobody watches what it changes.
Today every tool that reads the account and every command that changes watchlists, alerts and notifications is always
registered.

ADR 0006 keeps orders and transfers out of the code, but the session token Thndr issues would allow them. A login
that leaves `order:write`, `funding:write` and `investor:write` out of the requested scopes
([auth.md](../api/auth.md)) still received a token with every scope. We have not tested whether Thndr offers a narrower
token (for example the limited-access token ThndrX uses for some reads). This decision does not depend on the answer.

## Decision

We will add two switches, both read at start-up:

- `THNDR_ACCOUNT=off` (privacy mode) removes the portfolio tools, `get_notifications` and `mark_notifications_read`
  from the list of use cases before the MCP server and the CLI receive it. A removed tool is not listed and cannot be
  called.
- `THNDR_WRITES=off` (write lock) removes every command except the login steps.

As a second layer, the HTTP clients that carry the session token check each request before it is sent. In privacy
mode they refuse paths with an account segment and strip money keys (cash, balance, buying power and similar) from
responses. Under the write lock they refuse every method but GET. A refused request fails with `ACCESS_DENIED` and
never reaches Thndr. The login clients carry no token and are not checked.

Both switches are opt-in: unset, thndr-mcp behaves as it does today.

Both switches restrict only the process started with them. They do not contain an agent that can run commands or read
files as the same user. Such an agent can start the CLI without the variables, which uses the same saved session
([ADR 0013](0013-persisted-login-flow-and-shared-session.md)), or read the token from the session file. Real isolation
needs the session kept out of the agent's reach, with a separate OS user or a container, or a narrower token if Thndr
offers one.

## Consequences

- An agent whose only way to Thndr is a thndr-mcp process started with `THNDR_ACCOUNT=off` is limited to market data,
  watchlists and alerts, without code changes.
- A thndr-mcp process started with `THNDR_WRITES=off` cannot change watchlists, alerts or notifications, which suits
  unattended jobs. Other programs that can use the same session are not restricted.
- The guard works on paths, so a new account endpoint must be added to its list. The guard tests list the market
  paths that must stay reachable in privacy mode.
- We considered turning both switches on by default. That is safer for new users but removes the portfolio tools for
  everyone who has them today, so the choice stays with each deployment.
- ADR 0006 is unchanged: no use case places orders or moves money, with or without these switches.
