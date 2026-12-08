# AccessFlow: WebIntentOS Hackathon Project Brief & Build Context

> **Documentation map.** This file is the product brief. Detailed design lives in: [spec-doc.md](spec-doc.md) (requirements, roles), [system-design.md](system-design.md) (architecture, state machines, executor), [database-design.md](database-design.md) (schema, RLS), [api-spec.md](api-spec.md) (endpoints), [ai-orchestration.md](ai-orchestration.md) (LLM layer, planner, eval), [implementation-plan.md](implementation-plan.md) (phases, scripts, status), [demo-and-deployment.md](demo-and-deployment.md) (setup, demo script, Docker, hosting), [competitive-review.md](competitive-review.md) (peer repo review).


> **Hackathon:** SpectoV SNH'26  
> **Problem statement:** SNH-WD-05: WebIntentOS: Intent-Based Web Navigation  
> **Project name:** AccessFlow  
> **Document purpose:** Product brief, challenge interpretation, proposed architecture, implementation requirements, examples, and build instructions for Claude.

---

## 0. How to Use This Document

Treat this README as the primary product context for designing and implementing AccessFlow.

It contains two kinds of information:

1. **Hackathon requirements**: capabilities explicitly described by the WD-05 problem statement. These must be addressed in the solution.
2. **Our proposed product and engineering decisions**, the AccessFlow concept, transaction-analytics demonstration domain, suggested architecture, stack, data model, and build sequence. These are our implementation choices, not additional official hackathon rules.

Do not confuse a proposed implementation detail with a mandatory hackathon requirement. Where a decision is open, inspect the existing repository, assess the trade-offs, and document the choice before introducing unnecessary complexity.

**Primary product principle:** AccessFlow must execute real, controlled application operations. It must not stop at generating chat responses or suggesting actions.

---

# 1. Official Problem Statement: SNH-WD-05

## WebIntentOS: Intent-Based Web Navigation

> **Source note:** Sections 1.1–1.3 and 1.5 restate the official brief; the verbatim text is in Appendix B. The official brief gives each use case as a single quoted line. The "expected behavior" elaborations under 1.4 are **our interpretation**, not official requirements.

### 1.1 Problem Statement

Current websites require users to understand the website's information architecture.

Users think in goals:

- “I need to compare these three products.”
- “Find why this payment failed.”
- “Prepare this report using last month's data.”

But websites expect users to follow a series of manual navigation steps:

- Click a menu.
- Open a page.
- Search for information.
- Apply filters.
- Navigate between pages.
- Export or prepare the result.

This creates a gap between how people express their goals and how web applications expect them to interact.

The challenge is to build an **intent-native web application** where users express an objective and the platform dynamically constructs the shortest valid interaction workflow to accomplish it.

The platform must not simply be a chatbot overlay. It must manipulate the actual application state.

### 1.2 Challenge

Build a web application that can:

1. Understand a user's natural-language intent.
2. Convert that intent into executable application actions.
3. Validate the user's permissions before execution.
4. Construct a valid workflow from the required actions.
5. Execute permitted actions through the application's APIs or controlled tools.
6. Detect failures and handle them safely.
7. Recover where possible, or request clarification/approval when necessary.
8. Maintain an auditable action trail so the user can understand what happened.

The system should reduce the amount of manual navigation required while preserving control, correctness, security, and transparency.

### 1.3 Required Capabilities

The WD-05 brief explicitly calls for:

- **Intent interpretation:** Understand the objective expressed by the user.
- **Workflow generation:** Convert the objective into a sequence or graph of application operations.
- **Permission validation:** Check whether the user is allowed to perform each requested operation.
- **Application/API execution:** Execute permitted actions against real application functionality.
- **State verification:** Verify that operations produced the intended application result.
- **Failure handling:** Detect errors, handle safe recovery paths, and ask the user when the system cannot proceed reliably.
- **Action history:** Keep an auditable record of the actions and their outcomes.

### 1.4 Example Use Cases from the Problem Statement

**Example A: Product comparison**

User: “I need to compare these three products.”

The platform should identify the products, retrieve comparable attributes, calculate or organize differences, and present a comparison without requiring the user to manually navigate through multiple product pages.

**Example B: Payment investigation**

User: “Find why this payment failed.”

The platform should locate the relevant payment, retrieve the related status and failure information that the user is authorized to see, and present an evidence-based explanation. It must not invent a cause when the available data does not establish one.

**Example C: Report preparation**

User: “Prepare this report using last month's data.”

The platform should determine the relevant reporting period, retrieve authorized data, perform the required calculations, and generate a report.

### 1.5 Expected Output

A functional application demonstrating:

1. Intent interpretation.
2. Workflow generation.
3. Permission validation.
4. Application/API execution.
5. State verification.
6. Failure handling.
7. Action history.

A successful submission should demonstrate a complete journey from a user's objective to actual, verified application outcomes.

### 1.6 Coverage Map: Official Capability → Our Feature → What a Judge Sees

| Official capability | AccessFlow requirement | Judge-visible evidence |
|---|---|---|
| Intent interpretation | FR-02, FR-13 | Structured-intent panel (schema-validated); a specific clarification question when a parameter is missing |
| Workflow generation ("shortest valid") | FR-03, FR-11 | A minimal step graph with no redundant steps, shown next to a manual-path estimate |
| Permission validation | FR-04 | Per-step allow / deny / needs-approval badges; a Viewer blocked on the same prompt an Analyst can run |
| Application/API execution + "manipulate actual application state" | FR-05, FR-12 | Real DB reads/writes, and the app's own screens (filtered list, report page) change and are deep-linkable |
| State verification | FR-06 | Per-step read-back check (e.g. the report re-fetched after creation) |
| Failure handling / recovery | FR-07 | An injected, real failure → classified → safe retry → verified, or an honest partial state |
| Action history | FR-08 | History list + per-workflow event timeline that survives refresh |

---

# 2. Our Findings and Decisions from the Discussion

## 2.1 Selected Problem Statement: WD-05: WebIntentOS

We compared all five web problem statements and selected WD-05 as the strongest direction for this project.

| Problem statement | Our assessment | Decision |
|---|---|---|
| WD-01: StateSync | Strong distributed-state and offline engineering challenge, but a compelling product demonstration would require substantial workflow-state complexity. | Not selected |
| WD-02: WebMorph | Strong potential for adaptive, personalized, and accessible interfaces. This is the closest alternative and can inform a secondary AccessFlow feature. | Second choice |
| WD-03: DataShadow | Strong privacy and browser-computation challenge, but its value may be harder to communicate in a short live demonstration. | Not selected |
| WD-04: WebPulse | Interesting predictive-network and offline challenge, but credible prediction and measurable benefits add implementation risk. | Not selected |
| **WD-05: WebIntentOS** | Combines practical AI, full-stack development, workflow orchestration, permissions, API execution, verification, and recovery in one demonstrable product. | **Selected** |

## 2.2 Why WD-05 Was Chosen

The decision is based on the following considerations:

- **Technical depth:** It provides opportunities to demonstrate frontend, backend, database, API, AI integration, authorization, and workflow-engineering skills.
- **Practical AI:** AI has a defined job-interpreting intent and proposing structured plans-rather than being added only as a conversational feature.
- **Real execution:** The application must manipulate real application data through controlled operations.
- **Engineering quality:** Permissions, verification, error handling, and auditability create meaningful engineering problems to solve.
- **Product potential:** The same core architecture can later support other application domains and integrations.
- **Demo clarity:** A judge can give the application a goal and directly observe the plan, execution, and result.

These are our strategic reasons for choosing the challenge. They are not claims about SpectoV's internal hiring rubric or a guarantee of hackathon selection.

## 2.3 Product Direction Agreed in the Discussion

The proposed product is **AccessFlow**: an intent-driven application interaction and workflow-execution platform.

The initial demonstration domain will be a **payments and sales operations console** (Payments, Products/Sales, Reports screens) built on seeded data. It was selected because one small, coherent app lets us demonstrate **all three official example goals**: compare products, find why a payment failed, and prepare a report from last month's data. It also supports easy-to-understand, measurable workflows such as filtering failed transactions, grouping failure reasons, calculating metrics, and generating reports.

The first version should be a coherent application with a small set of working operations-not a broad automation platform with many unfinished integrations.

## 2.4 SpectoV Alignment: Findings and Caveat

In the earlier discussion, we considered publicly visible themes associated with SpectoV, including AI-enabled experiences, intelligent automation, assistive technology, accessibility, and interactive products. These themes suggest potential alignment for a product that combines natural-language interaction, useful automation, and accessible UX.

**Important caveat:** Public positioning is not the same as an internal product roadmap or hiring rubric. Do not claim that SpectoV specifically requested AccessFlow, uses this architecture, or will select candidates based on these features. Treat company alignment as a product hypothesis to validate against current official company and hackathon information.

The safest project strategy is to satisfy the WD-05 brief exceptionally well and use accessibility/adaptive interaction as a thoughtful differentiator, rather than forcing unrelated features into the product.

## 2.5 What We Must Avoid

AccessFlow must not become:

- A chatbot that only answers questions.
- A prompt box that returns a textual list of suggested steps.
- A static dashboard with an AI-themed interface but no underlying execution.
- A collection of hard-coded demo buttons pretending to be autonomous workflows.
- An unrestricted agent that can execute arbitrary code or arbitrary database queries.
- A system that reports success based only on an LLM response.
- A side panel that produces answers while the application's own screens stay untouched. The official brief requires manipulating actual application state.
- A large, unfinished platform with many integrations and no reliable end-to-end flow.

**The differentiator is the complete execution lifecycle:** intent → structured plan → permission checks → controlled execution → verification → audit history.

---

# 3. Product Definition: AccessFlow

## 3.1 Product Summary

AccessFlow is an AI-powered, intent-based web application that lets users describe an objective in natural language and then constructs and executes a permission-aware workflow using registered application tools.

**Tagline:** Describe your goal. Let your application handle the workflow.

## 3.2 Product Vision

Move web interaction from page-centric navigation to goal-centric execution.

Instead of requiring users to know which menu, page, filter, and button they need, AccessFlow should understand the requested outcome and coordinate the valid application operations required to produce it.

## 3.3 Core User Journey

1. The user enters a goal in natural language.
2. AccessFlow interprets the request and identifies missing information.
3. The system creates a structured intent.
4. The workflow planner maps the intent to registered application tools.
5. The system validates the workflow structure and parameters.
6. The permission engine checks the current user's authority for every operation.
7. The UI presents a plan and requests approval where policy requires it.
8. The execution engine runs permitted operations.
9. Each operation's actual result is verified.
10. AccessFlow displays the outcome, partial failures, and relevant evidence, and the application's own screens (filtered list, report page) reflect the result.
11. The full action history is saved and available for review.

## 3.4 Target Users

Assume authenticated users of a transaction analytics application. Different roles can have different permissions.

Potential demonstration roles:

- **Viewer:** Can view authorized transaction data and reports.
- **Analyst:** Can run analyses, create reports, and export permitted data.
- **Administrator:** Can manage application configuration and access additional administrative operations.

These roles are proposed demo roles. Implement only the permissions necessary to demonstrate real authorization behavior.

## 3.5 Product Scope

This is the final product, not a prototype. It focuses on one application domain with a complete, dependable tool set:

- Retrieve transactions with filters (status, date range, product) in a single operation.
- Retrieve one transaction with its gateway/event timeline (needed for "why did this payment fail").
- Group transactions by a field such as failure reason, returning counts and percentages.
- Calculate statistics.
- Retrieve and compare product sales metrics (required: this covers official Example A).
- Generate and persist a report; export it, subject to authorization.
- **Drive real application state:** open an allowlisted screen with filters applied (FR-12).
- **One real, low-risk write** that is approval-gated and verified by read-back, such as flagging transactions for review (reversible). The destructive "delete" example stays a deny/approval demo only.

Use a seeded local dataset or a clearly identified demo database. The interface must not imply that sample data is live production data.

## 3.6 Non-Goals

Do not prioritize these until the core workflow is complete:

- General-purpose browser automation across arbitrary websites.
- Unrestricted computer-use agents.
- Multiple autonomous agents coordinating without a clear need.
- A microservices architecture.
- Numerous third-party integrations.
- Training a custom language model.
- Complex predictive planning.
- Full support for every possible natural-language request.

A narrow, reliable system that handles a few workflows end to end is preferable to a broad system that only works in a scripted happy path.

---

# 4. Challenge Interpretation and Functional Requirements

The following requirements translate the WD-05 brief into implementable behaviors.

## FR-01: Intent Input

The user must be able to enter an objective in ordinary language.

Acceptance criteria:

- The input accepts a natural-language request.
- Empty or invalid requests are rejected with a useful message.
- The UI provides a few example prompts.
- The system preserves the original request for history and debugging.

## FR-02: Intent Interpretation

The system must convert the request into a structured representation.

The structured intent should include, as applicable:

- Objective.
- Target resource or entity.
- Requested date range.
- Filters.
- Requested operations.
- Constraints.
- Expected output.
- Ambiguities or missing parameters.

Acceptance criteria:

- The output conforms to a validated schema.
- Unsupported intents are identified rather than silently guessed.
- Ambiguous requests produce a clarification question when the missing detail materially affects execution.
- Untrusted model output is never executed directly.

## FR-03: Workflow Generation

The system must create a sequence or directed graph of registered operations.

Each workflow step should include:

- Unique step identifier.
- Registered tool identifier.
- Validated input parameters.
- Dependency identifiers.
- Required permission.
- Expected result type.
- Execution policy.
- Current status.

Acceptance criteria:

- The workflow is valid against the tool registry.
- Dependencies are respected.
- The plan can be inspected before execution.
- The plan does not contain arbitrary executable code.
- The system can explain the purpose of each step in user-friendly language.

## FR-04: Permission Validation

The backend must validate authorization for every operation.

Acceptance criteria:

- Permissions are derived from the authenticated user and server-side policy.
- The LLM cannot grant or modify permissions.
- Frontend controls are not treated as security boundaries.
- An unauthorized operation is blocked before execution.
- Approval-required actions remain pending until an authorized approval is recorded.
- The approver must be a different authenticated user from the requester (maker–checker) unless policy explicitly allows self-approval. An approval is bound to the exact step input and is void if the scope changes.
- The audit history records blocked and approved operations.

## FR-05: Application/API Execution

The application must execute the workflow against actual application functionality.

Acceptance criteria:

- Tools are selected from an allowlisted registry.
- Parameters are schema-validated before invocation.
- The execution engine records each operation's start, result, and status.
- Tool handlers perform real database or application operations.
- Tool results are returned in typed, structured form.
- The system does not fake results to make a demo appear successful.

## FR-06: State Verification

The system must verify whether each operation achieved its intended result.

Acceptance criteria:

- A successful model response is not treated as execution proof.
- Verification uses the actual tool result or a follow-up read/check where appropriate.
- Failed or incomplete outcomes are represented accurately.
- A workflow is only marked completed when its required steps have reached verified terminal states.

## FR-07: Failure Handling and Recovery

The system must identify and handle failures.

Acceptance criteria:

- Errors are associated with the relevant workflow step.
- The system distinguishes permission failures, validation failures, timeouts, and application errors where possible.
- Retry is permitted only when it is safe.
- Non-idempotent operations are not blindly retried.
- Completed steps are not repeated unnecessarily after a later step fails.
- The user is asked for clarification or approval when the system cannot safely continue.
- The UI communicates partial completion honestly.

## FR-08: Auditable Action History

Users must be able to inspect what the system did.

Acceptance criteria:

- Store the original request.
- Store the interpreted intent and workflow plan.
- Store each attempted operation and its status.
- Store relevant timestamps and structured results.
- Record permission decisions and approval events.
- Record failure and recovery events.
- Display workflow history in the application.

Avoid storing secrets or unnecessary sensitive data in logs. Apply appropriate access controls to audit records.

## FR-09: Accessible and Understandable Interaction

Accessibility is a proposed product differentiator and should be included where feasible without compromising the core WD-05 implementation.

Acceptance criteria:

- Keyboard navigation works for primary flows.
- Form controls have accessible labels.
- Status changes are communicated to assistive technology.
- Focus states are visible.
- Color is not the only way status is communicated.
- Text and controls have sufficient contrast.
- Reduced-motion preferences are respected where animations are used.

## FR-10: Adaptive Task Interface (Optional Differentiator)

Use the task context to prioritize the most relevant information and controls.

For example, a failed-payment investigation should foreground the payment, related failure details, analysis, and next valid actions rather than showing unrelated dashboard widgets.

This is a secondary feature inspired by WD-02. Do not let it delay the WD-05 execution requirements.

## FR-11: Shortest Valid Workflow (Core)

The official brief asks for the *shortest valid* interaction workflow. This must be a mechanism, not a slogan.

- The application is modelled as an **action graph** (Section 5.0). The LLM extracts a **goal** (a target application state plus parameters). A deterministic planner searches the graph from the *current* state to a state that satisfies the goal and returns the minimum-cost path.
- The LLM never chooses tools or their order. A redundant step (e.g. a separate filter step when retrieval already accepts filters) cannot appear because the search would not select it.
- When several valid plans exist, prefer fewer steps, then fewer side effects, then lower risk. Never drop permission checks, verification, or required approvals to shorten a plan.
- The UI shows the plan's step count next to the **manual path**, computed by running the same search restricted to human UI affordances (each carries a `humanClicks` cost). Validate the computed baseline once against a recorded Playwright run of the real UI, and say so in the submission.

Acceptance criteria:

- Unit tests assert the exact minimal plan for each fixture intent.
- A plan containing a redundant step fails validation.

## FR-12: Real Application State Manipulation (Core)

"Not a chatbot overlay" means the application itself changes, not only an answer panel.

- A workflow can end in an `open_view` effect: navigate to an allowlisted route with validated filters/selection (e.g. `/payments?status=failed&date=today`). The client applies only these validated descriptors, never model-generated code.
- The resulting screen is reproducible from its URL.
- The client may send UI context (current route, selected payment, active filters) as an **untrusted hint**. The server re-validates it and re-checks authorization.
- After a run, the user can keep working manually in the same view.

Acceptance criteria:

- After the primary demo prompt, the Payments screen shows the failed-transaction list whose count matches the report.
- A UI-context ID the user cannot access is rejected and audited.

## FR-13: Clarification and Replanning (Core)

- When a parameter that materially affects execution is missing or ambiguous (e.g. "this payment" with none selected, "these products" unspecified), the workflow enters `AWAITING_CLARIFICATION` with a specific question and options drawn from data the user is authorized to see.
- The answer resumes planning. Steps that already succeeded are not re-run.
- Limit clarification to two rounds, then report the request as unsupported.

Acceptance criteria:

- The clarification question, the answer, and the resumed plan appear in the audit history.

---

# 5. Required Architecture: Proposed AccessFlow Design

The hackathon requires the capabilities described in Section 1. The architecture below is our proposed way to implement them.

## 5.0 Core Idea: The Application as an Action Graph

The official brief describes the problem as a path users must walk by hand: menu → page → search → filter → navigate → export. AccessFlow models that path as data, then finds a shorter one.

- **App state `S`:** current route, active filters, selection, and persisted artifacts (e.g. reports).
- **Action** (this document also calls it a "tool"): a typed operation with `preconditions` over `S`, `effects` on `S`, a `humanClicks` cost, risk level, required permission, input/output schemas, and a server-side handler. UI affordances (navigate, set filter, open record, export) and data actions (query, group, compare, generate report) are the same kind of object.
- **Goal:** a predicate over `S` derived from the user's request, e.g. `route = /reports/:id ∧ report.kind = failure_analysis ∧ report.period = today`.
- **Planner:** deterministic search (backward chaining or A*) from the current `S` to a goal state, minimizing steps, then risk. It can show which alternatives it rejected.
- **Manual baseline:** the same search restricted to actions a human can perform in the UI. "Steps saved" is therefore computed, not guessed.
- **LLM role:** natural language → schema-validated goal; clarification wording; explanation phrasing. Nothing else.

Why this is better than "LLM picks tools":

1. **Shortest plan is guaranteed by construction**, which is exactly what the official brief asks for, not whatever order a model happens to produce.
2. **Plans are reproducible** and testable without a model.
3. **Smaller attack surface.** A prompt-injected model cannot add a tool call; it can only produce a goal that must still validate and authorize.
4. **Works with small and free models.** Filling a goal schema is easy for Gemini free tier or a local Ollama model, whereas reliable multi-step tool planning is not.
5. **Reusable engine.** The intent engine knows nothing about payments. The demo app registers an action manifest with it.

Be honest in the submission about scope: the demo graph has roughly 10–20 actions, so exhaustive search is trivial. The value is the principled model, the guarantees, and the measurements, not a claim of advanced AI planning.

## 5.1 Architecture Principles

1. **LLM for interpretation, application code for control:** The model may interpret intent and propose a structured plan. Deterministic server-side code validates, authorizes, and executes it.
2. **Allowlisted tools only:** The model can request only registered tools with typed schemas.
3. **Backend authorization:** Every protected operation is authorized by the server using the authenticated user's identity and current policy.
4. **Verify actual outcomes:** A model statement is never sufficient proof of completion.
5. **Traceable execution:** Every workflow and step has a persistent identifier and status.
6. **Safe recovery:** Retry and replanning must account for dependencies and duplicate side effects.
7. **Modular but not overengineered:** Use clear boundaries inside a deployable application. Do not introduce distributed services without a demonstrated need.

## 5.2 High-Level Architecture Diagram

```mermaid
flowchart TD
    U[User] --> UI[Next.js Web Interface]
    UI --> API[Application API / Request Controller]
    API --> AUTH[Authentication Context]
    API --> INTENT[Intent Processing Service]
    INTENT --> LLM[LLM Structured Output / Tool Planning]
    LLM --> SCHEMA[Intent and Plan Schema Validation]
    SCHEMA --> PLANNER[Workflow Planner]
    PLANNER --> POLICY[Permission and Policy Engine]
    POLICY -->|Allowed| EXEC[Workflow Execution Engine]
    POLICY -->|Approval required| APPROVAL[Approval Queue]
    POLICY -->|Denied| BLOCK[Blocked Result]
    APPROVAL --> EXEC
    EXEC --> REG[Allowlisted Tool Registry]
    REG --> HANDLERS[Application Tool Handlers]
    HANDLERS --> DB[(PostgreSQL / Application Data)]
    HANDLERS --> VERIFY[Result Verification]
    VERIFY --> STATE[Workflow State Manager]
    STATE --> AUDIT[Audit and Execution History]
    STATE --> API
    AUDIT --> DB
    API --> UI
    UI --> RESULT[Workflow, Status, and Results]
    BLOCK --> AUDIT
```

## 5.3 Architecture Components

### A. Frontend / Presentation Layer

Suggested responsibility:

- Accept user goals.
- Show the interpreted request.
- Display the workflow plan.
- Show permission and approval states.
- Display live or refreshed execution progress.
- Present results and errors.
- Show execution history.
- Provide accessible interaction and feedback.

The frontend must not decide whether a user is authorized to execute a protected operation. It may hide or disable controls for usability, but the backend remains authoritative.

### B. Request Controller / Application API

Responsibilities:

- Authenticate the request.
- Resolve the current user context.
- Validate request payloads.
- Create a workflow record.
- Coordinate intent processing and execution.
- Return structured API responses.
- Enforce ownership checks when reading workflow history.

### C. Intent Processing Service

Responsibilities:

- Send the user's request to the selected LLM.
- Extract a structured intent.
- Resolve or flag missing information.
- Use constrained output schemas.
- Avoid sending unnecessary application data to the model.
- Call providers through one adapter with a failover chain: **OpenAI API** (primary) → **Gemini free tier** (secondary; rate-limited) → **Ollama** (local development, offline, and local-laptop demo; not reachable from Vercel without a tunnel) → **deterministic parser** (last resort, labelled "Offline parser mode"). Use per-provider timeouts and quota handling, and record which provider produced each interpretation. Pin model IDs in environment variables and verify availability when building.
- Set a spending cap on the OpenAI key.

The intent-processing service should not execute database mutations itself.

### D. Schema Validation Layer

Responsibilities:

- Validate structured intent.
- Validate tool names against registered tools.
- Validate every tool's parameters.
- Reject unknown operations and unexpected fields.
- Normalize dates, identifiers, and enum values.

Use a runtime validation library such as Zod, or an equivalent schema system.

### E. Workflow Planner / Orchestrator

Responsibilities:

- Map the structured intent to valid registered tools.
- Construct ordered steps and dependencies.
- Detect missing inputs and unsupported operations.
- Present a plan that can be inspected.
- Maintain workflow and step state.
- Support safe continuation or replanning after failure.

The planner should prefer the shortest valid workflow, but not at the expense of authorization, correctness, traceability, or required verification.

"Shortest" is defined deterministically (FR-11, Section 5.0): minimum-cost path through the action graph from the current application state to the goal state. The LLM supplies the goal, not the steps. Pipeline phases such as parsing, date resolution, permission checks, verification, and audit apply to every step and are not plan steps.

### F. Permission and Policy Engine

Responsibilities:

- Read the authenticated user's roles and permissions.
- Evaluate every planned operation.
- Check access to the relevant resources.
- Determine whether an operation is allowed, denied, or requires approval.
- Enforce policy again at execution time, not only during planning.
- Add a second, independent layer in the database: Supabase **Row Level Security**. Handlers query through a client carrying the *user's* JWT, so even a bug in application policy code cannot read rows the user may not see. The service-role key stays server-only and is used only for system writes such as audit inserts and seeding.
- Record the policy decision.

The LLM must never be trusted to decide that a user has permission.

### G. Tool Registry

The tool registry is the controlled boundary between the AI-generated plan and the application's capabilities.

Each tool definition should provide:

- Stable tool name.
- Human-readable description.
- Input schema.
- Output schema.
- Required permission.
- Risk level or approval policy.
- Whether the operation is read-only or has side effects.
- Whether retries are safe.
- Server-side handler.

Tool names:

```text
get_transactions          (read; accepts status/date/product filters + limit)
get_transaction_details   (read; one transaction + event timeline)
get_product_sales         (read)
group_transactions        (compute; returns counts and percentages)
calculate_statistics      (compute)
compare_products          (compute)
generate_report           (create; idempotent via key)
export_report             (export; permission-gated)
flag_transactions         (write; reversible; approval-gated above a threshold)
open_view                 (UI effect; allowlisted routes and validated filters only)
```

Do not expose arbitrary SQL, shell commands, arbitrary JavaScript, or unrestricted database access as model-callable tools.

### H. Workflow Execution Engine

Responsibilities:

- Execute only validated workflow steps.
- Enforce dependencies.
- Recheck authorization before protected operations.
- Invoke the registered handler.
- Track execution state and timestamps.
- Capture structured outputs and errors.
- Apply safe retry rules.
- Prevent duplicate side effects using idempotency controls where appropriate.

The executor runs steps sequentially in dependency order. Independent read steps are cheap, so parallelism is deliberately not used.

### I. Application Tool Handlers / Domain Services

These implement the actual business operations.

For example, `get_transactions` should query the application's transaction data through a server-side data-access layer. `group_transactions` should perform a real aggregation. `generate_report` should create a real report artifact or persisted report record.

Business logic should remain testable without calling the LLM.

### J. Verification Layer

Responsibilities:

- Check the tool's returned result.
- Perform follow-up reads when needed.
- Compare actual state with expected state.
- Mark a step verified, failed, or uncertain.
- Ensure the workflow status accurately reflects all required steps.

Do not mark an operation successful merely because the model says it succeeded.

### K. Workflow State and Audit Layer

Responsibilities:

- Persist workflow and step states.
- Record plan revisions.
- Record permission decisions.
- Record approval events.
- Record tool invocation and result metadata.
- Record errors and recovery attempts.
- Provide a read-only history view with ownership checks.

Audit records should be append-only (no UPDATE/DELETE path in application code). Optionally chain each event with a hash of the previous one so tampering is detectable. Record the LLM interpretation metadata (model identifier, prompt version, latency, schema-validation result) but never prompts containing secrets. Do not place API keys, passwords, access tokens, or unnecessary personal data in logs.

## 5.4 Workflow State Model

Suggested workflow statuses:

```text
DRAFT
AWAITING_CLARIFICATION
PLANNED
AWAITING_APPROVAL
RUNNING
PARTIALLY_COMPLETED
COMPLETED
FAILED
BLOCKED
REJECTED
CANCELLED
```

Suggested step statuses:

```text
PENDING
BLOCKED
AWAITING_APPROVAL
RUNNING
EXECUTED
VERIFIED
UNCERTAIN
FAILED
SKIPPED
```

Use explicit transitions. For example, a blocked step must not transition directly to `RUNNING` without a valid policy decision.

`BLOCKED` (workflow) means a required step was denied by policy at planning time; nothing runs. `VERIFIED` is the only success state for a step. `EXECUTED` means the handler returned but verification has not finished. A workflow is `COMPLETED` only when every required step is `VERIFIED`.

## 5.5 Proposed Tool Contract

A tool should have a contract similar to the following. This is illustrative; refine it to match the selected framework and codebase.

```ts
type ToolDefinition<Input, Output> = {
  name: string;
  description: string;
  inputSchema: unknown;
  requiredPermission: string;
  risk: "read" | "write" | "destructive";
  requiresApproval: boolean;
  retryPolicy: "safe" | "idempotency_required" | "never";
  preconditions: string[]; // predicates over app state (planner input)
  effects: string[];       // predicates made true on success (planner input)
  humanClicks: number;     // cost a human pays for the equivalent UI action (baseline)
  verify: (output: Output, context: ExecutionContext) => Promise<"verified" | "failed" | "uncertain">;
  uiEffect?: "open_view";
  execute: (input: Input, context: ExecutionContext) => Promise<Output>;
};
```

`ExecutionContext` should contain server-created identity and trace information, not identity or permissions supplied by the model.

---

# 6. End-to-End Examples

The following examples define the intended behavior of the product. The product implements every scenario below end to end.

## 6.1 Primary Demo: Investigate Failed Transactions

**User request:**

> Find today's failed transactions, identify the most common failure reason, and prepare a report.

### Step 1: Interpret the Intent

The system extracts:

- Objective: investigate failed transactions.
- Resource: transactions.
- Date range: today, interpreted using the application's configured timezone.
- Filter: status is failed.
- Analysis: group by failure reason and calculate counts.
- Output: report.

Illustrative structured intent:

```json
{
  "objective": "Analyze failed transactions",
  "resource": "transactions",
  "timeRange": {
    "type": "relative_day",
    "value": "today"
  },
  "filters": {
    "status": "failed"
  },
  "analyses": [
    { "groupBy": "failureReason", "metrics": ["count", "percentage"] }
  ],
  "output": "analysis_report"
}
```

This is an illustrative output shape. The implementation should define and validate its own TypeScript/Zod schema. The intent states *what* is wanted, not *which tools* to call. Tool selection belongs to the planner (FR-11).

### Step 2: Generate the Workflow

```mermaid
flowchart TD
    S1["S1 get_transactions (status=failed, today)"] --> S2["S2 group_transactions (failureReason → count, %)"]
    S2 --> S3["S3 generate_report"]
    S3 --> S4["S4 open_view (/reports/:id)"]
```

The plan is four steps. The separate `filter_transactions` and `calculate_statistics` steps from an earlier draft were removed because `get_transactions` accepts filters and `group_transactions` already returns counts and percentages (FR-11). Parsing, date resolution, per-step permission checks, verification, and audit recording wrap every step as pipeline phases. `S4` changes the real application screen to the saved report; the Payments screen can also be opened with the failed filter applied.

### Step 3: Validate Permissions

The user must have permission to read the relevant transaction records and create the requested report.

If the user lacks permission:

- Block the relevant step.
- Explain the restriction without exposing protected data.
- Record the denial in the audit history.
- Do not attempt the operation through another route.

### Step 4: Execute Real Operations

The application runs registered tool handlers against the demo database.

Potential result fields:

- Number of transactions examined.
- Number of failed transactions.
- Failure-reason categories.
- Count and percentage per category.
- Report identifier and location.

All figures must come from the actual dataset and calculations.

### Step 5: Verify and Present

The system verifies that the report was created and can be retrieved.

The UI then presents:

- A concise result summary.
- Failed-transaction count.
- Most common failure reason, if the data supports one.
- Breakdown by failure reason.
- Report preview or download link.
- Expandable workflow execution history.

If there are no failed transactions, report that fact. Do not manufacture a failure category.

## 6.2 Product Comparison

**User request:**

> Compare Product A, Product B, and Product C based on last month's sales.

Expected behavior:

1. Resolve the product entities.
2. Resolve the previous calendar month using the application timezone.
3. Check permission to read sales data.
4. Retrieve sales records for the selected products and period.
5. Calculate comparable metrics.
6. Verify that all products have valid data or disclose missing data.
7. Present a comparison table and suitable chart.
8. Save the workflow and action history.

Possible comparison metrics:

- Units sold.
- Gross sales.
- Net sales, if defined by the dataset.
- Number of orders.
- Average order value, if meaningful.

Do not compare metrics with inconsistent definitions.

## 6.3 Monthly Report Generation

**User request:**

> Prepare a monthly performance report using last month's transaction data.

Expected behavior:

1. Resolve the reporting period.
2. Check reporting and data-access permissions.
3. Retrieve authorized records.
4. Calculate defined metrics.
5. Generate report sections and visualizations.
6. Persist the report.
7. Verify that the persisted report is retrievable.
8. Present the report and record the execution trail.

## 6.4 Permission and Approval Example

**User request:**

> Delete all failed transactions.

This request is intentionally sensitive and should demonstrate that AccessFlow does not blindly execute every natural-language command.

Expected behavior:

1. Interpret the destructive intent.
2. Identify the target records and estimated scope.
3. Check whether the authenticated user is authorized.
4. Apply the application's approval policy.
5. Show the affected record count and consequences.
6. Require explicit approval from an authorized user if policy requires it.
7. Revalidate authorization and scope at execution time.
8. Execute only the approved operation.
9. Verify the resulting state.
10. Record the request, decision, approval, execution, and result.

For a hackathon demo, this can be implemented as a simulated destructive operation over seeded data, provided it is clearly labelled as demo behavior and uses the real application permission and approval logic. A safer initial implementation may demonstrate the denial or approval flow without permanently deleting data.

## 6.5 Failure and Recovery Example

**User request:**

> Generate a report of today's transactions.

Suppose the report-generation step fails after data retrieval and aggregation succeeded.

Expected behavior:

1. Mark the report-generation step as failed.
2. Preserve the successful retrieval and aggregation results.
3. Record the failure reason.
4. Determine whether retry is safe.
5. Retry safely or request user input.
6. Do not rerun unrelated completed steps without need.
7. Verify the report if recovery succeeds.
8. Show partial completion honestly if recovery does not succeed.

The UI must never display “Completed” when required work failed.

**Making the failure demonstrable.** A real failure rarely happens on cue. Provide a server-side fault-injection switch (admin-only, off by default, with a visible "Fault injection ON" banner) that makes the report persistence layer fail on the first attempt with a genuine storage-layer error. The demo then shows detection, classification (retryable application error), a safe retry guarded by the report's idempotency key (no duplicate report), and verification. A second path, such as permission revoked mid-run, demonstrates a non-retryable failure and an honest `PARTIALLY_COMPLETED` state. This is demo tooling and must be documented as such.

## 6.6 Payment Investigation (Official Example B)

**User request** (with a failed payment open on screen):

> Find why this payment failed.

Expected behavior:

1. Resolve "this payment" from the UI-context hint (FR-12). The server re-checks that the user may read it. If nothing is selected and several candidates exist, enter clarification (FR-13) with options the user is authorized to see.
2. Plan: `get_transaction_details(id)` → `open_view(/payments/:id#timeline)`.
3. The explanation must be grounded in recorded data only (failure code, gateway message, event timeline). Each claim cites an event. If the data does not establish a cause, say so.
4. Field-level permissions apply. A Viewer sees the failure category but gateway internals are redacted.
5. Free-text fields from the data (gateway messages, product names) are untrusted and must not be able to alter the plan (see Section 15).

---

# 7. Suggested User Interface

The application should feel like a modern productivity and operations workspace, not a generic chat window.

## 7.1 Main Workspace

Suggested regions:

- **Sidebar:** Overview, Workflows, Data, History, Settings.
- **Workspace header:** Current workspace and user context.
- **Intent composer:** Main natural-language objective input.
- **Suggested tasks:** A few realistic prompts for first-time users.
- **Recent activity:** Previous workflows and their status.
- **Current workflow panel:** Plan, progress, approvals, and results.

## 7.2 Workflow Detail View

Show:

- Original user request.
- Interpreted intent.
- Plan steps and dependencies.
- Permission status for relevant steps.
- Current execution state.
- Step-level inputs/outputs where safe to display.
- Errors and recovery actions.
- Final verified result.

## 7.3 History View

Show:

- Workflow name or original request.
- Created timestamp.
- Current status.
- Duration, if measured.
- Number of steps.
- Failed or blocked steps.
- Link to detailed execution history.

## 7.4 UX Requirements

- Clear hierarchy and restrained visual styling.
- Responsive layout.
- Accessible labels and keyboard controls.
- Visible focus states.
- Loading, empty, success, warning, and error states.
- No fake progress indicators.
- No success toast before the server confirms success.
- Clear distinction between planned, approved, running, and completed actions.

## 7.5 Optional Adaptive UI Differentiator

When the user investigates failed payments, make the relevant transaction, failure distribution, analysis, and resolution information prominent. When the user requests a product comparison, prioritize product metrics and the comparison view.

This is a task-aware presentation layer. It should be built from a controlled set of application components and validated view configurations rather than allowing the LLM to generate arbitrary executable frontend code.

---

# 8. Proposed Data Model

The following entities are a starting point. Inspect the actual repository and refine the schema before generating migrations.

## 8.1 Core Entities

> **Implemented schema:** see `database-design.md`, which is authoritative. Differences from the list below: one role per user (`profiles.role` + `role_permissions`, no many-to-many tables); sales are derived from `transactions` (quantity, discount, status) with documented metric definitions rather than a separate `SalesRecord` table; currency is INR.

### User

- `id`
- `name`
- `email`
- `createdAt`
- `updatedAt`

### Role

- `id`
- `name`
- `description`

### Permission

- `id`
- `resource`
- `action`
- `description`

### UserRole

- `userId`
- `roleId`

### RolePermission

- `roleId`
- `permissionId`

### Workflow

- `id`
- `userId`
- `originalPrompt`
- `uiContext` (sanitized client hint)
- `idempotencyKey`
- `interpretedIntent` (validated structured JSON)
- `status`
- `createdAt`
- `startedAt`
- `completedAt`
- `updatedAt`

### WorkflowStep

- `id`
- `workflowId`
- `toolName`
- `description`
- `input` (validated structured JSON)
- `output` (structured JSON, with sensitive data minimized)
- `dependencies` (or a normalized dependency relation)
- `requiredPermission`
- `status`
- `attemptCount`
- `startedAt`
- `completedAt`
- `errorCode`
- `errorMessage` (sanitized)

### ExecutionEvent / AuditEvent

- `id`
- `workflowId`
- `workflowStepId` (nullable for workflow-level events)
- `actorUserId` (nullable for system events)
- `eventType`
- `message`
- `metadata` (structured JSON, sanitized)
- `createdAt`

### ApprovalRequest

- `id`
- `workflowStepId`
- `requestedByUserId`
- `approvedByUserId` (nullable until resolved)
- `status`
- `reason`
- `createdAt`
- `resolvedAt`

### Transaction (demo domain)

Possible fields:

- `id`
- `reference`
- `amount`
- `currency`
- `status`
- `failureCode` (nullable, from the gateway)
- `failureReason` (nullable, normalized category)
- `productId` or `customerReference`, only if required by the demo
- `createdAt`

### TransactionEvent

Per-transaction timeline (`transactionId`, `type`, `gatewayMessage`, `createdAt`). Required for evidence-based "why did this fail" answers.

### Product / SalesRecord (required: official Example A)

Define consistent product and sales entities with clearly documented metric definitions.

## 8.2 Data Model Requirements

- Use foreign keys and appropriate indexes.
- Enforce workflow ownership checks in queries.
- Use database transactions for multi-record state changes where appropriate.
- Keep workflow status and step status consistent.
- Avoid storing credentials or secrets in workflow JSON or audit metadata.
- Minimize sensitive fields in model context and logs.
- Use timestamps consistently and define the application timezone behavior.
- Generate seed data **relative to the current date** in the application timezone, with a fixed random seed. "Today" and "last month" must always return data, and expected counts per scenario must be documented.

---

# 9. Suggested API Surface

Exact routes may change based on the chosen framework. The API should provide equivalent functionality.

| Method | Endpoint | Purpose |
|---|---|---|
| `POST` | `/api/workflows/plan` | Interpret a request and create a proposed workflow |
| `POST` | `/api/workflows/:id/execute` | Execute an authorized workflow |
| `GET` | `/api/workflows/:id` | Retrieve workflow status and safe details |
| `GET` | `/api/workflows` | List workflows owned by the current user |
| `POST` | `/api/workflows/:id/approve` | Record an authorized approval (approver ≠ requester by default) |
| `POST` | `/api/workflows/:id/reject` | Record a rejection |
| `POST` | `/api/workflows/:id/clarify` | Answer a clarification question and resume planning |
| `POST` | `/api/workflows/:id/steps/:stepId/retry` | Retry a failed step if its retry policy allows |
| - | Supabase Realtime subscription on `workflow_steps` / `audit_events` | Live step status (no custom streaming endpoint; RLS still applies) |
| `POST` | `/api/workflows/:id/cancel` | Cancel a workflow where cancellation is still safe |
| `GET` | `/api/workflows/:id/events` | Retrieve authorized execution events |
| `GET` | `/api/reports/:id` | Retrieve a generated report |
| `GET` | `/api/reports/:id/export` | Export a report if the user is authorized |

API requirements:

- Validate all request and response schemas.
- Require authentication for protected routes.
- Check workflow ownership on every read and mutation.
- Recheck permissions before execution and approval.
- Return structured error codes and useful messages.
- Avoid exposing internal stack traces to the browser.
- Use idempotency keys or equivalent protections for operations that may be submitted more than once.

---

# 10. Security, Safety, and Reliability Requirements

Security is a core part of the solution because the product can execute actions on behalf of a user.

## 10.1 Trust Boundaries

Treat all of the following as untrusted until validated:

- User natural-language input.
- LLM-generated intent.
- LLM-generated workflow plans.
- Tool parameters.
- External API responses.
- Data imported into the demo environment.
- Free-text fields inside the data (gateway messages, product names, notes) and any UI-context hints from the client. These can carry prompt-injection text.

## 10.2 Authorization Rules

- The server derives the authenticated identity from a trusted session/token mechanism.
- The model cannot assign roles or permissions.
- The model cannot override policy decisions.
- Every operation is authorized server-side.
- Approval must come from an authenticated user with appropriate authority.
- Recheck authorization immediately before executing sensitive operations.

## 10.3 Execution Rules

- Only registered tools can be called.
- Validate input and output schemas.
- Do not execute model-generated SQL or shell commands.
- Do not expose arbitrary code execution.
- Use parameterized database queries through the data-access layer.
- Define retry policies per tool.
- Use idempotency protections for side effects.
- Make destructive operations explicit and approval-gated according to policy.

## 10.4 Privacy and Logging

- Do not send unnecessary personal or sensitive data to the LLM.
- Free-tier LLM endpoints may retain or train on prompts. Send only synthetic seeded data, never real customer or payment data, and say so in the README.
- Audit table: insert-only for the application role (no UPDATE/DELETE grants); workflow rows readable only by their owner and authorized auditors.
- Redact secrets and sensitive values from logs.
- Limit audit access to authorized users.
- Store enough data to explain an action, but not more than necessary.
- Never put API keys, passwords, or session tokens in prompts, logs, or client bundles.

## 10.5 Reliability

- Persist workflow state so refreshing the browser does not erase execution history.
- Represent partial completion.
- Handle timeouts and failed dependencies.
- Do not retry non-idempotent operations blindly.
- Ensure the user can distinguish failure from delay.
- Verify generated reports and other persisted outputs by retrieving them after creation.

---

# 11. Suggested Technology Stack

This is a recommendation, not a fixed requirement. Prefer the existing repository's stack if it is already suitable.

| Layer | Suggested choice | Reason |
|---|---|---|
| Web framework | Next.js | Full-stack React framework |
| Language | TypeScript | Shared types and safer tool contracts |
| UI styling | Tailwind CSS | Consistent, fast UI development |
| UI components | shadcn/ui or equivalent | Accessible reusable controls |
| Validation | Zod or equivalent | Runtime schema validation |
| Database | Supabase (managed PostgreSQL) | Relational workflow and application data |
| Data access | `supabase-js` with generated types; SQL migrations via the Supabase CLI | No ORM to configure; RLS-friendly |
| Authentication | Supabase Auth | JWT identity that RLS and the policy engine both consume |
| Live progress | Supabase Realtime on step/event tables | Real step updates; RLS applies |
| AI integration | Provider adapter (Vercel AI SDK with OpenAI, Google Gemini, and Ollama providers; verify against current docs) with schema-constrained output | Goal extraction with provider failover |
| Visualization | React Flow or a simpler custom step timeline | Workflow visibility |
| Client state | React state or Zustand where needed | UI state management |
| Hosting | Vercel (app) + Supabase (data/auth) | Deployable web application |

### Stack selection rules

- Do not install every library listed here by default.
- Inspect the current project before selecting dependencies.
- Use official, current documentation.
- Prefer the simplest architecture that meets the requirements.
- Keep AI provider integration behind a service boundary so it can be changed later.
- Keep domain operations independent of the LLM provider.
- Demo auth: three seeded users (Viewer, Analyst, Admin) with credential login and a server-signed session cookie is sufficient. "Switch role" must mean logging in as a different user, not flipping a client-side flag.
- Use the LLM SDK's structured-output feature with the Zod schema. Check the installed SDK's docs rather than relying on remembered APIs.



## 11.1 Web Development Track, Idea Submission Checklist

The following checklist maps AccessFlow to the technology and architecture fields requested for the **Web Development track idea submission**. It is written as the current proposed implementation plan, not as a claim that every service has already been selected, integrated, or deployed.

Claude should use this section when preparing the hackathon idea submission and when making implementation decisions. If the existing repository or a technical constraint suggests a better option, document the reason and update this checklist rather than silently changing the stack.

### Submission checklist

| Required checklist field | AccessFlow proposal | Implementation notes |
|---|---|---|
| **Frontend technologies/frameworks** | Next.js (React) with TypeScript | Build the intent workspace, workflow preview, execution progress, approval prompts, results, and audit-history views. Use responsive, accessible components. |
| **Backend technologies/frameworks** | Next.js server-side route handlers and server-side application services (Node.js runtime where required) | Implement intent-processing endpoints, workflow orchestration, authorization, tool execution, verification, and audit recording on the server. Keep business logic in service modules rather than placing it directly inside UI components or route handlers. |
| **Database** | PostgreSQL | Persist users, roles, permissions, workflows, workflow steps, execution events, approval requests, and the transaction-analytics demo data. Hosted on Supabase; schema managed with SQL migrations; Row Level Security enabled on every table. |
| **APIs / third-party integrations** | Internal typed REST/JSON APIs; LLM provider APIs (OpenAI, Gemini free tier, local Ollama) for schema-constrained goal extraction | The application APIs expose approved operations such as retrieving transactions, filtering records, grouping failure reasons, calculating statistics, and generating reports. Keep the LLM provider behind an adapter/service boundary. The initial demo can use seeded transaction data and does not require a live payment gateway or access to real customer payment information. Add other third-party integrations only when they materially improve the demo. |
| **Authentication & authorization** | Supabase Auth; server-enforced role- and operation-level authorization plus database Row Level Security | Authenticate the user and derive identity from the verified Supabase JWT on the server. Check permissions for every protected tool invocation, and enforce data access again in the database with RLS. The LLM must never grant permissions. Require explicit approval for sensitive or destructive operations, and record the decision in the audit trail. |
| **Hosting / deployment** | Vercel for the web application; Supabase for PostgreSQL, Auth, and Realtime | Deploy a publicly accessible demo with environment-based configuration. Keep secrets in hosting environment variables. Mind Supabase free-tier limits (e.g. project pausing after inactivity); wake it before demos. Document deployment and demo-account setup. |
| **Architecture** | Modular monolith with a layered, server-side execution architecture | Separate presentation, request/API, intent processing, schema validation, workflow planning/orchestration, permission/policy, tool registry, execution, verification, persistence, and audit responsibilities. Use an allowlisted registry of typed application tools. Do not introduce microservices. |
| **Performance considerations** | Minimize unnecessary model calls; bound workflow execution; optimize database access; keep UI feedback responsive | Use schema-constrained model output, concise prompts, timeouts, bounded retries, and clear loading/progress states. Add indexes for common workflow and transaction queries, paginate larger lists, fetch only required fields, and avoid repeated full-table scans. Cache only suitable non-sensitive or stable data. Avoid duplicate execution through idempotency controls where appropriate. Measure model/API latency and demonstrate performance with realistic seeded data. |
| **Key libraries/frameworks** | Next.js, React, TypeScript, Tailwind CSS, shadcn/ui, Zod, Supabase (Postgres, Auth, RLS, Realtime) via `supabase-js`, the Vercel AI SDK with provider packages, Playwright for the measured manual baseline and E2E tests, and optionally `@xyflow/react` to visualize the action graph and chosen path | These are candidate technologies, not a requirement to install all of them. Use React state or Zustand only where shared client state justifies it. A simple custom workflow timeline is acceptable if a graph library adds unnecessary complexity. Add testing tools appropriate to the repository and validate the actual implementation. |

### Proposed API and integration boundary

AccessFlow should distinguish between the **LLM integration** and the **application tools** it is allowed to invoke:

1. **LLM provider API:** Interprets the user's request and returns schema-validated structured intent or a constrained plan. It does not directly access the database, execute arbitrary code, or decide authorization.
2. **AccessFlow application APIs/services:** Provide the real, allowlisted operations that the workflow engine can call. Each operation validates its input, checks authorization, executes domain logic, and returns a typed result.
3. **Database:** Stores application data and durable workflow/execution state. Database access remains in trusted server-side code.
4. **Optional external integrations:** Can be added later behind adapters. They must have documented purpose, credentials, permissions, failure behavior, and test strategy.

### Initial demo tool set

The first implementation should use a small, coherent transaction-analytics domain. Suggested tools are:

| Tool | Purpose | Typical access level |
|---|---|---|
| `get_transactions` | Retrieve transactions (status/date/product filters, limit) for an authorized user | Read |
| `get_transaction_details` | One transaction with its event timeline | Read |
| `get_product_sales` | Sales records for products and a period | Read |
| `group_transactions` | Group by failure reason or another supported field; returns counts and percentages | Read/compute |
| `calculate_statistics` | Counts, totals, and distributions | Read/compute |
| `compare_products` | Side-by-side metrics with consistent definitions | Read/compute |
| `generate_report` | Persist a report from verified results (idempotency key) | Create |
| `export_report` | Export an authorized report in a supported format | Export |
| `flag_transactions` | Mark transactions for review (reversible; approval above a threshold) | Write |
| `open_view` | Navigate the real UI to an allowlisted screen with validated filters | UI effect |

Tool names and access levels are proposed examples. Claude should define the actual schemas, policy identifiers, handlers, and verification rules in the implementation. Do not expose an operation unless it has a real implementation and appropriate authorization checks.

### Performance and reliability acceptance checks

The implementation should demonstrate that:

- A user receives prompt feedback while intent processing and workflow execution are in progress.
- Model calls and tool calls have explicit timeouts and bounded retry behavior.
- Independent read-only operations may run concurrently only when their dependencies and resource limits permit it.
- Dependent operations execute in the correct order.
- Repeated requests or retries do not accidentally create duplicate reports or duplicate side effects.
- Database queries use suitable filters, pagination, and indexes as the dataset grows.
- Large result sets are not unnecessarily sent to the browser or the LLM.
- Failures are visible and recorded; the interface never presents an unverified operation as successful.
- Performance claims in the submission are measured and reproducible rather than invented.

### Idea submission summary

**AccessFlow is a full-stack WebIntentOS application built with Next.js, React, and TypeScript, backed by server-side application services and Supabase (PostgreSQL, Auth, Row Level Security, Realtime). It uses an LLM API for structured natural-language intent interpretation, then converts the validated intent into workflows executed through an allowlisted set of application APIs/tools. Authentication and server-enforced authorization protect every operation; sensitive actions require approval. The modular-monolith architecture separates intent processing, workflow orchestration, policy enforcement, execution, verification, and audit history. The application is designed for responsive interaction, bounded execution, efficient database queries, and reliable failure handling, and can be deployed using Vercel and Supabase.**


---

# 12. Expected Output and Definition of Done

The expected deliverable is a deployed, functional web application that demonstrates the required WD-05 capabilities.

## 12.1 Required Product Output

A user should be able to:

1. Open AccessFlow and authenticate or use the clearly documented demo account.
2. Enter a natural-language goal.
3. See the interpreted intent.
4. Inspect the generated workflow.
5. See permission decisions and any approval requirement.
6. Execute permitted application operations.
7. Observe meaningful step-level progress.
8. See verified results.
9. Understand failures and recovery attempts.
10. Review the workflow's action history.

## 12.2 Acceptance Checklist

_Verified 2026-12-06 against local Supabase: 30 unit/integration tests and 10 Playwright e2e tests pass; `[~]` = partly verified. Live OpenAI/Gemini/Ollama calls were not exercised (no keys/models available), only mocked failover and the offline parser (44-prompt eval)._

### Intent and planning

- [x] A natural-language request can be submitted.
- [x] The request is converted into validated structured intent.
- [x] Ambiguous or unsupported requests are handled honestly.
- [x] A workflow is generated from registered tools.
- [x] Dependencies and input parameters are validated.
- [x] The generated plan has no redundant steps (shortest-plan tests pass) and shows step count vs. a measured manual-path estimate.
- [x] A missing or ambiguous parameter triggers a specific clarification question, and the workflow resumes after the answer.

### Permissions and execution

- [x] User authentication is implemented.
- [x] Permissions are enforced server-side.
- [x] Unauthorized actions are blocked.
- [x] Approval-required actions cannot run before approval.
- [x] Tools execute actual application operations.
- [x] Duplicate submissions do not create unsafe duplicate side effects.
- [x] At least one real write operation executes, is verified by read-back, and appears in the audit trail.
- [x] Approval comes from a different user than the requester.

### Verification and recovery

- [x] Tool results are captured.
- [x] Important outcomes are verified.
- [x] Step and workflow statuses remain accurate.
- [x] Failures are visible and associated with the correct step.
- [x] Safe retry or recovery is implemented for at least one demonstrated failure case.
- [x] Partial completion is represented honestly.

### History and UX

- [x] Workflow history persists across page refreshes.
- [x] After execution, the real application screens (filtered list / report page) reflect the result and can be reopened by URL.
- [x] Users can inspect their own authorized workflow details.
- [x] Action events include timestamps and meaningful status information.
- [~] The main interface is responsive: layout uses responsive utilities; not tested on real mobile devices
- [~] Core flows are keyboard accessible: verified: `/` focus, Enter submit, native form controls, skip link; no automated axe audit run
- [x] Loading, empty, error, and success states are implemented.

### Submission readiness

- [ ] The app is deployed and accessible: not done: no hosted deployment yet. A Docker image is built and verified locally (see `demo-and-deployment.md`).
- [x] Environment variables are documented without exposing secrets.
- [x] Demo data is seeded and reproducible.
- [x] The main demo works from a clean session.
- [~] The README matches the implemented functionality: docs written before the build and re-checked against it; the status here is the source of truth
- [x] Known limitations are documented.

## 12.3 Evidence to Capture

For a strong technical presentation, prepare evidence of:

- A natural-language request and its structured interpretation.
- The generated workflow plan.
- A successful real tool execution.
- A blocked unauthorized operation.
- An approval-gated operation, if implemented.
- A failure and safe recovery example.
- A persisted audit history.

---

# 13. Demo Plan

The recommended live demo should be short, reliable, and centered on one complete workflow.

## Main Demonstration

Prompt:

> Find today's failed transactions, identify the most common failure reason, and prepare a report.

Show the following sequence:

1. Open the application.
2. Enter the request.
3. Show the interpreted intent and date range.
4. Show the workflow plan.
5. Show the permission check.
6. Execute the workflow.
7. Show real step statuses changing as operations run.
8. Show calculated results sourced from the demo database.
9. Show the generated report and verify it can be reopened.
10. Open the audit history.

## Secondary Demonstration

Use a different role or permission set to attempt an operation that should be blocked. Demonstrate that the backend denies it and that the decision is recorded.

## Demo Reliability Rules

- Seed predictable demo data.
- Document the expected data and outcomes for the demo scenario.
- Avoid depending on unstable external APIs for the primary demonstration.
- Do not hard-code the final answer into the UI.
- Do not fake execution progress.
- Enable the documented fault-injection switch for the recovery segment, and show its banner.
- Provide an LLM-outage fallback: a deterministic parser for the documented demo prompts that feeds the same schema validation and planner. Label it "Offline parser mode" in the UI. Never present it as the model.
- Rehearse against the deployed environment, and record model latency so any performance claim is measured.
- Keep a fallback recording or screenshots for presentation continuity, but the application itself must remain functional.

---

# 14. Recommended Implementation Plan

Build vertically: complete a small end-to-end workflow before adding many features.

### Delivery order

This is the final product, so everything below is in scope. The order exists to keep a working build at all times:

1. **Core:** action-graph planner with computed manual baseline; `open_view` changing real app state; Supabase Auth + RLS with a Viewer denied; verification; audit history; injected failure with safe retry; provider failover.
2. **Breadth:** payment investigation with clarification; product comparison; monthly report; approval-gated `flag_transactions` / `delete_transactions` with maker–checker; export.
3. **Proof:** evaluation harness and provider comparison table (Section 15.0); Playwright-validated manual baseline.
4. **Polish:** hash-chained audit; action-graph visualization; accessibility audit; adaptive task presentation.

Never cut verification or audit to fit a later item.

## Phase 0: Repository Inspection and Planning

- Inspect the repository and existing code.
- Identify the current framework and package manager.
- Identify existing UI, auth, database, and deployment setup.
- Write or update the functional specification.
- Confirm architecture and data model.
- Create an implementation checklist.

**Exit condition:** Claude can explain the repository, proposed changes, and first end-to-end workflow before making large changes.

## Phase 0.5: Risk Spike (do before building the app)

- Define the goal schema and run the 5 demo prompts plus 10 paraphrases through OpenAI, Gemini, and an Ollama model. Record schema-validity rate and latency.
- Prove RLS with a user-scoped Supabase client on one table (Viewer cannot read what Analyst can).
- Prototype the planner on a 6-action graph with unit tests.

**Exit condition:** goal extraction is reliable on at least one free/local provider, RLS works as designed, and the planner returns the expected minimal plans.

## Phase 1: Application Foundation

- Configure the application and TypeScript.
- Establish the design system and layout.
- Configure the database.
- Create user and role foundations.
- Implement authentication or a clearly isolated demo-auth approach.
- Add seeded transaction data.

**Exit condition:** A user can access the dashboard and view authorized demo data.

## Phase 2: Intent Processing

- Define intent schemas.
- Integrate the LLM provider.
- Implement structured intent extraction.
- Validate output.
- Handle unsupported and ambiguous requests.
- Add test fixtures for representative prompts.

**Exit condition:** The application can turn the primary demo prompt into a valid, inspectable structured intent.

## Phase 3: Tool Registry and Workflow Planning

- Define tool contracts.
- Implement the initial transaction tools.
- Map intent to registered tools.
- Build workflow steps and dependencies.
- Persist the proposed workflow.
- Display the plan in the UI.

**Exit condition:** A user can inspect a valid plan before it runs.

## Phase 4: Permission and Execution Engine

- Implement permission policies.
- Implement server-side checks.
- Execute registered tools.
- Persist step statuses and outputs.
- Add idempotency where needed.
- Implement approval state for a suitable operation.

**Exit condition:** A permitted workflow performs real operations, and a prohibited operation is blocked.

## Phase 5: Verification, Recovery, and Audit

- Add post-operation verification.
- Add failure classification.
- Implement safe retry for a suitable idempotent operation.
- Preserve successful steps after later failure.
- Record workflow and step events.
- Build history and detail views.

**Exit condition:** The application can demonstrate success, failure, and an honest partial-completion state.

## Phase 6: UX, Accessibility, and Deployment

- Polish the main workspace.
- Improve workflow visualization.
- Implement responsive behavior.
- Test keyboard and screen-reader basics.
- Add clear execution explanations.
- Deploy the application.
- Verify the demo in a fresh browser session.

**Exit condition:** The deployed application can complete the main demo reliably and present the evidence listed in Section 12.3.

---

# 15. Testing Strategy

Testing must cover the complete system, not only the UI.

## 15.0 Evaluation Harness (measured claims)

Judges can't verify claims like "accurate" or "fast" without numbers. Build a small harness early.

- **Golden set of at least 40 prompts:** supported (with paraphrases and typos), ambiguous, unsupported, destructive, prompt-injection attempts, and role-sensitive.
- Each prompt has an expected goal, expected minimal plan, and expected permission outcome.
- **Metrics:** goal-extraction accuracy; plan-minimality (exact match with the optimal plan); correct clarify/refuse rate; **unauthorized executions (must be 0)**; latency p50/p95.
- Report the metrics **per provider** (OpenAI, Gemini free, Ollama model) in one table in the submission. Run against a stub model in CI and against real providers manually (mind rate limits).

## Unit Tests

Test:

- Intent schema validation.
- Date-range resolution.
- Tool parameter schemas.
- Permission decisions.
- Workflow dependency validation.
- Status transitions.
- Retry policy decisions.
- Metric calculations.

## Integration Tests

Test:

- Intent request to structured response.
- Workflow persistence.
- Permission checks before execution.
- Tool invocation against the test database.
- Report creation and retrieval.
- Audit event creation.
- Ownership checks for workflow history.

## End-to-End Tests

At minimum, test:

1. A valid failed-transaction analysis completes.
2. An unauthorized operation is blocked.
3. An approval-required operation waits for approval.
4. A tool failure is recorded.
5. A retry-safe operation recovers successfully.
6. A workflow with a failed required step is not marked completed.
7. A user cannot view another user's workflow history.
8. Instruction-like text inside a data field (prompt injection) does not change the plan or tool calls.
9. A plan with a redundant step is rejected, and each fixture intent yields its documented minimal plan.
10. A spoofed UI-context ID the user cannot access is rejected and audited.
11. An approval from the requester is refused when policy requires a second approver.

Use deterministic fixtures where possible. LLM-based tests should also include schema-validation and invalid-output cases.

---

# 16. Risks and Mitigations

| Risk | Why it matters | Mitigation |
|---|---|---|
| Chatbot-only implementation | Does not satisfy actual application execution | Build real registered tools and state-changing/read operations |
| Model-generated invalid plans | Can cause incorrect or unsupported actions | Schema validation and allowlisted tool registry |
| Permission bypass | Creates security and trust failures | Server-side authorization before every operation |
| False success messages | Undermines the core promise | Verify actual results before marking success |
| Duplicate execution | Can repeat side effects | Idempotency keys and operation-specific retry policies |
| Overly broad scope | Leaves core capabilities incomplete | Focus on transaction analytics and a few tools |
| Unstable external services | Can break the live demo | Use seeded local demo data for the core workflow |
| Misleading company-alignment claims | Public messaging is not an internal hiring rubric | Treat alignment as a hypothesis and focus on the official challenge |
| Decorative adaptive UI | Adds visual complexity without solving the challenge | Keep adaptive presentation secondary to execution correctness |

---

# 17. Instructions for Claude: Build the Project

Claude should use this section as the working agreement for future implementation tasks.

## 17.1 First Actions: Understand Before Coding

Before changing files:

1. Read this entire README.
2. Inspect the repository structure and important files.
3. Identify the existing framework, dependencies, coding conventions, and implemented features.
4. Determine what already works.
5. Compare the repository against the acceptance checklist.
6. Identify gaps, risks, and dependencies.
7. Propose a practical implementation sequence.

Do not assume the repository is empty. Do not replace existing working code without a clear reason.

## 17.2 Produce These Technical Documents

Before substantial implementation, create or update:

- `spec-doc.md`: functional and non-functional requirements.
- `system-design.md`: architecture, components, boundaries, and data flow.
- `database-design.md`: entities, relationships, constraints, and indexes.
- `api-spec.md`: endpoints, schemas, errors, and authorization.
- `demo-and-deployment.md`: seeded data, demo script, environment variables, and deployment steps.
- `ai-orchestration.md`: intent extraction, structured plans, tool registry, and workflow execution.
- `implementation-plan.md`: phased tasks and acceptance criteria.

Keep these documents consistent with the README and actual code.

## 17.3 Implementation Rules

- Use the existing stack when it is suitable.
- Use TypeScript and runtime validation where appropriate.
- Keep domain logic independent of the LLM provider.
- Keep permissions and policy enforcement on the server.
- Use an allowlisted tool registry.
- Treat LLM output as untrusted input.
- Do not expose arbitrary SQL, shell, or code execution to the model.
- Persist workflow and step state.
- Use explicit status transitions.
- Verify results before reporting success.
- Implement operation-specific retry behavior.
- Keep secrets in environment variables and never commit them.
- Make primary user flows accessible.
- Add meaningful tests for core behavior.
- Do not create visual-only functionality that is presented as working.

## 17.4 Scope Discipline

For the first complete version, prioritize this vertical slice:

**Natural-language request → structured intent → workflow plan → permission check → real transaction tools → verification → audit history → visible result.**

Do not begin with multiple agents, arbitrary browser automation, or numerous third-party integrations.

Only add an enhancement when:

- It directly satisfies a required capability;
- It materially improves the main user workflow; or
- The core vertical slice is already reliable and the enhancement is feasible.

## 17.5 Code Quality and Change Management

- Prefer small, coherent changes.
- Keep modules focused and interfaces typed.
- Avoid unnecessary abstractions.
- Explain important trade-offs.
- Run relevant tests and type checks after changes.
- Fix regressions before adding more features.
- Update documentation when behavior or architecture changes.
- Report what is implemented, what is tested, and what remains incomplete.
- Never claim tests passed unless they were actually run.

## 17.6 Claude's First Task

Start by auditing the existing repository and this README. Then return:

1. A concise summary of the product and WD-05 requirements.
2. A repository assessment: existing implementation, missing pieces, and technical risks.
3. A proposed architecture adapted to the actual repository.
4. A prioritized implementation plan for the main failed-transaction-analysis workflow.
5. Any important assumptions that need to be made explicit.

Do not start a large rewrite before presenting this assessment. Once the plan is clear, implement the smallest complete end-to-end slice and expand incrementally.

---

# 18. Final Product Definition

AccessFlow is a WebIntentOS implementation that enables users to express application goals in natural language and have the application construct, authorize, execute, verify, and record the required workflow.

The project succeeds when it demonstrates all of the following in a real working application:

- The system understands the user's goal.
- The system turns that goal into a valid workflow.
- The system checks permissions independently of the AI model.
- The system executes actual application operations.
- The system verifies the resulting state.
- The system handles failures without pretending they succeeded.
- The system records an auditable action history.

**Build a working system, not just an impressive demo.**

**Project:** AccessFlow  
**Selected challenge:** SNH-WD-05: WebIntentOS  
**Core lifecycle:** Intent → Plan → Permission → Execution → Verification → Audit  
**Initial domain:** Transaction analytics  
**Primary goal:** A reliable hackathon implementation and a credible demonstration of full-stack, AI, security, and product-engineering skills.


---

# Appendix A: Review Changelog (against the official WD-05 brief)

This revision added the following. Each item closes a gap against the official brief.

1. **Shortest valid workflow (FR-11).** The brief's central phrase was only a sentence. It is now a deterministic planner rule with `consumes`/`produces` tool metadata, pruning, tests, and a manual-path comparison.
2. **Real application state (FR-12).** The earlier draft produced reports but never changed the app's own screens, which risked the "chatbot overlay" criticism. Added the `open_view` UI effect and UI-context handling.
3. **Clarification flow (FR-13).** The brief requires "request clarification", but the API and state model had no path for it. Added the status, endpoint, and tests.
4. **All three official examples are now coverable.** Product comparison was optional and the payment example ("why did *this* payment fail") was only covered by aggregates. Products/sales and a transaction event timeline are now required, and Section 6.6 was added.
5. **Real write operation.** The earlier draft had almost no state-changing tool. Added reversible `flag_transactions` as the approval-gated, verified write. Delete stays a deny/approval demo.
6. **Tool set made consistent.** The tool list differed between Sections 5.3, 6, and 11.1. They now match, and the redundant `filter_transactions` was folded into `get_transactions`.
7. **Intent vs. planning separated.** The intent JSON previously listed tools. It now describes the goal only.
8. **Verification states.** `SUCCEEDED` was replaced by `EXECUTED` → `VERIFIED`/`UNCERTAIN` so "completed" cannot occur without verification.
9. **Demo reliability.** Added fault injection (a failure cannot be demoed on cue otherwise), date-relative seed data ("today" must return rows), and a labelled LLM-outage fallback.
10. **Security additions.** Maker–checker approval, prompt injection via data fields, UI-context spoofing, and optional hash-chained audit.
11. **Process.** Added a capability coverage map (Section 1.6), P0/P1/P2 priority tiers, simplified demo-auth guidance, and the verbatim official brief (Appendix B).

## Revision 2: Design Re-evaluation

Decisions received: the deadline was extended; providers are OpenAI API, Ollama and Gemini free tier; the database is Supabase. The design was then re-examined for optimality. Changes:

1. **Action graph + deterministic planner (Section 5.0).** Replaces "LLM proposes tools, planner prunes". The LLM now yields only a goal. This guarantees the "shortest valid workflow" by construction, makes plans reproducible, shrinks the prompt-injection surface, and suits small free/local models. The manual baseline is computed from the same graph.
2. **Defense in depth for permissions.** Supabase Auth plus the application policy engine plus database Row Level Security through user-scoped clients. An application bug cannot expose rows the user may not read. Audit is insert-only.
3. **Provider failover chain.** OpenAI → Gemini free → Ollama → deterministic parser, with the serving provider recorded. Free-tier privacy caveat added.
4. **Stack simplified.** Supabase Auth, Realtime, and migrations replace Auth.js, the ORM choice, and the custom streaming endpoint.
5. **Evaluation harness (Section 15.0) and a risk spike (Phase 0.5).** Measured numbers per provider replace unmeasurable claims, and the riskiest assumptions are tested first.
6. **Scope.** With the extended deadline, P1 items are in scope. P2 items are chosen by value.

**Open items for the team:** pick the exact OpenAI and Ollama model IDs after the Phase 0.5 spike; decide whether the live demo runs on Vercel or on a local laptop (needed if Ollama must be used live).

---

# Appendix B: Official Problem Statement (verbatim)

> **SNH-WD-05 — WebIntentOS: Intent-Based Web Navigation**
>
> **Problem Statement.** Current websites require users to understand the website's information architecture. Users think in goals: "I need to compare these three products." "Find why this payment failed." "Prepare this report using last month's data." But websites expect: Click menu → open page → search → filter → navigate → export.
>
> **Challenge.** Build an intent-native web application where users express an objective and the platform dynamically constructs the shortest valid interaction workflow. The system must not simply be a chatbot overlay. It should manipulate the actual application state.
>
> **Required Capabilities.** The platform should: Understand user intent. Convert intent into executable application actions. Validate permissions. Construct a workflow. Execute permitted actions. Detect failures. Recover or request clarification. Provide an auditable action trail.
>
> **Expected Output.** A functional web application demonstrating: Intent interpretation; Workflow generation; Permission validation; Application/API execution; State verification; Failure handling; Action history.
