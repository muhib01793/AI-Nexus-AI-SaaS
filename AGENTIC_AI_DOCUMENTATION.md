# Agentic AI documentation

The support operations flow is intentionally constrained. It loads a ticket only after tenant authorization, asks the AI provider for a grounded response draft, and creates a persistent approval request. A simple documented keyword rule proposes ticket priority; model text cannot choose or execute tool calls. Organization admins can approve, then explicitly execute the one allowlisted `set_ticket_priority` action. Execution validates status and priority, scopes the ticket to the tenant and writes an audit event in a transaction.

Prompt injection defenses: system instruction marks history and retrieved content as untrusted; retrieved data is passed as context; the model has no database/tool credentials; all tool execution remains in Nest code behind membership/RBAC checks and strict enums. This does not eliminate prompt injection in generated draft text, so users must review before use.

Limitations: draft generation is provider-dependent, priority logic is a heuristic, no external email/CRM tools exist, execution logs are database records rather than full model traces, and approval does not prove the generated response is correct. Add security evaluations, redaction, bounded context, usage budgets and independent tool audit before production.
