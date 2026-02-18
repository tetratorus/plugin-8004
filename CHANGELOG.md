# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

---

## [Unreleased]

### Added

- **Agent resolution (official vs legacy)**  
  - New `resolveCurrentAgent(runtime)` in `utils/agent-resolver.ts` returns either `{ mode: 'official', agentId: bigint }` or `{ mode: 'legacy', agentId: string }` (or `null`).  
  - **Why:** The plugin supports two contract models (official ERC-8004 split registries vs legacy/custom registries). A single resolution rule lets providers and actions choose the correct backend without duplicating action names or confusing users. Environment variable `ERC8004_AGENT_ID` is always a string; we **infer** mode by parsing it as a non-negative integer (official) or treating it as a string (legacy).

- **`formatFeedbackSummary(summary)`** in `utils/format-reputation.ts`  
  - **Why:** Official ReputationRegistry exposes aggregated feedback as `(count, summaryValue, summaryValueDecimals)`, not a single scalar. This helper formats that for display in providers and CHECK_REPUTATION so the UX is human-readable.

- **Dual-path reputation provider**  
  - Reputation provider now branches on `resolveCurrentAgent`: official path uses IdentityService + ReputationService and `getSummary`/`formatFeedbackSummary`; legacy path keeps the previous behavior (ERC8004Service, `checkAgentAcrossRegistries`, scalar reputation).  
  - **Why:** One provider name, one UX; backend is chosen by config so the same agent can work with official contracts (numeric token ID) or legacy registries (string ID) without separate "official" vs "legacy" providers.

- **Dual-path registration status provider**  
  - Same pattern: official path shows agentId (uint256), owner, URI, wallet ownership, and feedback summary; legacy path unchanged.  
  - **Why:** Consistency with reputation provider and CHECK_REPUTATION; users see "official" or "legacy" mode and the right data for the contract set they use.

- **Dual-path CHECK_REPUTATION action**  
  - "My reputation" / "self" / "me" use `resolveCurrentAgent`; "agent 42" is resolved as bigint (official); "bob" / "alice" as string (legacy). Official path calls `ReputationService.getSummary(agentId)` and `formatFeedbackSummary`; legacy path keeps `getAgentReputation(string)` and `formatReputation`.  
  - **Why:** One action name (CHECK_REPUTATION_ERC8004) for both contract types. ReputationRegistry has no `getAgentReputation(string)`; it has `getSummary(agentId, ...)`. So we must branch by resolved agent type and call the correct service.

- **Exported type `ResolvedAgent`** in `types.ts`  
  - **Why:** Shared contract for resolver, providers, and CHECK_REPUTATION so we don’t drift between "official vs legacy" and "bigint vs string" in different places.

- **Unit tests** for `resolveCurrentAgent` and `formatFeedbackSummary`  
  - **Why:** Lock behavior and avoid regressions when changing resolver or formatter; tests use mocks so they don’t require a live chain.

### Changed

- **Reputation provider**  
  - Now calls `resolveCurrentAgent` first; if official, uses Identity + Reputation services only (no ERC8004Service in official branch).  
  - **Why:** Official path must not call `getAgentReputation(string)`; that selector does not exist on ReputationRegistry.

- **Registration status provider**  
  - Same: resolve first, then branch. Official path does not require ERC8004Service.  
  - **Why:** Official mode is fully served by IdentityService and ReputationService; ERC8004Service is for legacy only.

- **CHECK_REPUTATION**  
  - Validates if either ERC8004Service or ReputationService is available (so official-only setups can use the action).  
  - **Why:** Previously validation required ERC8004Service; now we support deployments that only have official contracts.

### Deprecated

- **ERC8004Service** (legacy service)  
  - JSDoc `@deprecated` added: for legacy/custom monolithic registries only; for official ERC-8004 use IdentityService, ReputationService, and numeric agent ID.

- **Legacy actions: registerAgent, endorseAgent, penalizeAgent**  
  - JSDoc `@deprecated` added: for legacy/custom registries; for official use REGISTER_AGENT_ERC8004, GIVE_FEEDBACK, and CHECK_REPUTATION with numeric agent ID.  
  - **Why:** These actions call contract methods that don’t exist on the official Identity/Reputation contracts (e.g. `registerAgent(string,string,string)`, `endorseAgent`, `penalizeAgent`). We keep them for compatibility with custom registries that use the legacy interface; users of official contracts should use the official actions.

### Documentation

- **README**  
  - New "Official vs legacy configuration" section describing numeric vs string `ERC8004_AGENT_ID` and which actions to use.  
  - **Why:** So users know how to target official vs legacy contracts and why the same env key has different semantics by type.

- **USAGE.md**  
  - Short note that `ERC8004_AGENT_ID` numeric => official, string => legacy, and that the same providers/CHECK_REPUTATION work for both.

---

## [1.0.0] (prior to dual-path work)

- Official ERC-8004 path: IdentityService, ReputationService, register-agent-erc8004, give-feedback, chain-registry, split ABIs.
- Legacy path: ERC8004Service, registerAgent, endorseAgent, penalizeAgent, checkReputation (legacy only), providers using legacy service.
- Custom registries that use the legacy interface depend on legacy registerAgent / getAgentReputation.
