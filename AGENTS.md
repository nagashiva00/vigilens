# Vigilens agent instructions

- Use the [Vigilens project plan](./project-plan.md) as the source of truth. Read the relevant sections before making decisions about requirements, architecture, data models, integrations, or implementation. If the plan and repository disagree, flag the discrepancy to the user before making a consequential change.
- If the plan and repository leave a material requirement, design decision, or deployment setting unresolved, ask the user a focused question. Wait for the answer before proceeding with dependent work and continue independent work where possible.
- Implement features end to end according to the plan. Connect user-facing flows to the backend and data layer where applicable. Verify each feature through its normal entry points, exercise relevant error paths, and run the available project tests and build checks before marking work complete.
- Use the connected GitHub plugin to check for an existing Vigilens repository and create one if needed. Track progress with focused commits and descriptive commit messages.
- Use the connected Cloudinary plugin for media workflows specified in the plan. Use the connected Vercel plugin to deploy the finished product and verify the core workflows on the live deployment. Ask the user about any required account, project, or environment choice that the available context does not resolve.
