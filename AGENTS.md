# Agent Guidelines

## General Rules

- Work directly in the current repository and preserve existing project conventions.
- Inspect relevant source and test files before changing code.
- Make focused changes that address the requested task.
- Use existing scripts, tools, and dependencies where available.
- Run the smallest relevant validation for each change, then broaden testing if necessary.
- Keep changes readable, maintainable, and free of unrelated edits.
- Do not modify or delete unrelated work.
- Report blockers, failed checks, and uncertainty clearly.

## Security and Sensitive Information

- Never expose, log, print, paste, or commit passwords, API keys, access tokens, private keys, credentials, session cookies, `.env` contents, or other secrets.
- Do not include sensitive values in source code, tests, comments, documentation, commit messages, or tool outputs.
- Use environment variables or the project's supported secret-management mechanism for secrets.
- Never hard-code real credentials or personal data. Use placeholders and test fixtures for examples.
- Do not add `.env`, credential, private-key, certificate, or secret-bearing files to version control.
- Before committing or pushing, inspect the diff and scan changed files for accidental sensitive data.
- Stop and report if a secret may have been exposed. Never attempt to hide or rewrite it by merely deleting it from a single file.
- Avoid collecting or sharing unnecessary personal, authentication, or confidential data.
- Follow repository-specific security policies and data-handling requirements.
