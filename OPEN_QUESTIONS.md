# Open questions

1. Which business workflows should execute real side effects (ticket assignment, reminders, sending replies), and which actions require one or multiple approvals?
2. What customer/lead fields, pipeline statuses and support service-level targets should the CRM enforce?
3. Which AI provider, region, model, data retention terms and organization-level usage caps are approved? Is customer data permitted to leave the selected AWS region?
4. Should knowledge document deletion be immediate, soft-deleted, or retention-driven? Are scanned PDFs/OCR and spreadsheets required?
5. Which browser and languages should voice support target? Is browser-vendor speech processing acceptable for sensitive business text?
6. What labeled datasets exist for lead conversion, churn, ticket intent/priority and sentiment? Who owns labels, consent and fairness review?
7. Which conversion events and customer satisfaction surveys are authoritative for analytics?
8. What authentication policy is required beyond password login (MFA, SSO/SAML, password recovery, invitations, email verification)?
9. Which AWS region, domain, account, data residency, budget, RPO/RTO and availability target should guide production deployment?
10. Should user membership roles be editable by organization owners, and what is the invitation/deprovisioning lifecycle?
11. What audit retention and export requirements apply, and who may view sensitive audit metadata?
12. Is a separate Python dependency lockfile and offline model artifact distribution required for deployment environments?
