# TypePilot Legal Review

**Review date:** December 21, 2026  
**Documents reviewed:** `legal/EULA.md` (v1.0), `legal/Privacy-Policy.md` (v1.0), `legal/Website-Disclaimer.md` (v1.0)  
**Context reviewed:** current repository source, `public/manifest.json`, `README.md`, `License.md`, and `package.json`

This memo is an issue-spotting review written from the perspective of a plaintiff's lawyer in Alberta. It is not a legal opinion and does not replace advice from Alberta counsel.

**Source-reel note:** The prompt referred to reels about how to make a privacy policy and tips. No such reels were found in the Obsidian vault `reels/` notes or in T3 message history. Only unrelated reels were found. These drafts are based on the prompt, the current code, and public legal sources. If the missing reels are provided, compare their tips against this package.

## Design choices made in the drafts

- **Courts of Alberta, not binding arbitration (EULA 15.2–15.4).** Alberta's Consumer Protection Act, section 16, makes a pre-dispute arbitration clause in a consumer transaction or consumer arbitration agreement void and unenforceable, subject to limited exceptions (for example, an agreement made after the dispute arises, or a choice preserved for the consumer). The drafts choose the courts of Alberta and expressly state that there is no mandatory arbitration.
- **Local-only privacy model (Privacy Policy 2, 3, and 6; EULA 8.2).** A source search found no network transmission in the current extension. The policy describes the actual storage keys and in-memory session data, including the retention of draft text until cleared.
- **Website disclaimer kept as a draft (Website 1–5).** No public TypePilot landing website currently exists. The 226-word page is ready to adapt if a website is launched, but the bracketed URLs must be replaced and the page must be hosted before it can link anywhere. If no website launches, this file is a template only.
- **Effective date set to December 21, 2026.** Update the effective date in all three documents if publication occurs later.

## ⚠️ ISSUES FOUND

### 1. Unfilled placeholders and missing seller identity (launch blocker)
- **Clauses:** EULA 1.2, 1.6, 1.8, 3.5, 16.5, 16.8; Privacy Policy 1.1, 1.5, 7.1–7.3, 7.5, 11.1; Website 4.
- **Issue:** The documents still contain `[DEVELOPER LEGAL NAME]`, `[MAILING ADDRESS]`, `[CONTACT EMAIL]`, `[PRIVACY EMAIL]`, `[WEBSITE URL]`, `[EULA URL]`, `[PRIVACY POLICY URL]`, and `[THIRD-PARTY NOTICES URL]`, as well as unresolved `[REVIEW]` flags. A consumer cannot identify or serve the contracting party. Alberta consumer protection law also expects meaningful supplier contact details in consumer transactions. A privacy contact with no monitored address does not support access or complaint rights.
- **Suggested fix:** Before any publication, insert the legal name (the individual's full legal name or the incorporated entity), any registered trade name, a monitored mailing address, a monitored support email, a monitored privacy email, the Privacy Officer's name or role, and live URLs. If paid features will be offered, add a telephone number and any other supplier information required by the Internet Sales Contract Regulation. Resolve every `[REVIEW]` flag with Alberta counsel, then remove every placeholder and review tag before publication.

### 2. Existing `License.md` conflicts with the EULA (launch blocker)
- **Clauses:** EULA 3.1, 3.2, 6.1, 6.2, 6.3, 16.1; repository `License.md`.
- **Issue:** The repository root is licensed under PolyForm Noncommercial 1.0.0. That license permits noncommercial use, modification, and distribution in some circumstances. The EULA forbids modification, reverse engineering, resale, and use in services to third parties, and it permits internal business use. A recipient who obtains the code from the repository could rely on PolyForm or argue that the documents conflict. The EULA 16.1 entire-agreement clause does not erase an existing copyright license.
- **Suggested fix:** Decide the licensing structure before distribution. Either replace or remove the PolyForm license for the distributed extension, or add a clear scope statement explaining which license governs the source repository and which governs the distributed extension. Do not impose EULA restrictions that contradict a license already granted for the same code. Have IP counsel confirm the final repository, build, and distribution terms.

### 3. The popup terms notice is not linked clickwrap and has no acceptance record (launch blocker)
- **Clauses:** EULA 2.1, 2.2, 2.4, 8.1, 8.3; Privacy Policy 4.2; `src/popup/App.tsx`.
- **Issue:** EULA 2.1 is written for a clickwrap screen. The popup now shows a notice on every open with an "I Agree" button, which helps give notice. However, the notice does not link to or display the EULA, Privacy Policy, or Website Disclaimer, does not include the exact sentence from EULA 2.1, and does not store an acceptance record. A user must click through it each time but can still never read the documents before using the extension. Notice-only or install-only assent may be disputed, and the Privacy Policy is incorporated by reference without being shown.
- **Suggested fix:** Link the notice to hosted copies of the EULA, Privacy Policy, and Website Disclaimer (or display the full documents plus a summary of key terms). Present the exact required sentence "By clicking 'I Agree' below the user accepts these terms." above the buttons, store the accepted version, date, and time in local storage, and re-prompt after material changes. If an acceptance record is stored, update Privacy Policy Sections 2.2, 3, and 5.4 to disclose it. Keep the every-open notice if desired, or switch to re-prompting only after material changes once the stored acceptance record exists. Also link both documents from the popup footer and the Chrome Web Store listing.

### 4. The intended-use wording and related marketing may be read as evading detection (high risk)
- **Clauses:** EULA 4.1, 4.3, 5.1, 7.4; Privacy Policy 2.1, 3.4; Website 1, 2.
- **Issue:** The mandated phrase "simulate natural human typing patterns" plus "privacy" and "automation" can be argued to describe a tool for disguising automated input from Google, instructors, or employers. Internal product notes and competitor research also use terms such as "humanizer," "avoid triggering paste detection," and detector comparisons. A plaintiff or regulator could use those materials to argue that the stated neutral purposes are pretextual or that the developer induces breaches of platform and academic rules. The clarifications in EULA 4.3 and Website 1 help, but they do not remove the risk.
- **Suggested fix:** Keep the mandated sentence, but consistently define "privacy" as local-only storage, not anonymity or concealment. Add an explicit no-evasion statement in the EULA and website, for example: "TypePilot does not bypass authentication, access controls, or platform detection systems and must not be used to deceive any person, institution, employer, or platform about who typed or authored text." Remove "humanizer," "undetectable," "avoid detection," "avoid paste detection," and similar phrases from public marketing, the Chrome listing, the README, and product scripts. Obtain a Google/Chrome platform-policy review before launch.

### 5. The prohibited-use clause may be narrower than the actual academic-integrity risk
- **Clauses:** EULA 4.1, 5.1, 5.2, 5.3; Website 2.
- **Issue:** The required clause focuses on "submitting work for academic credit that was not produced by the user." A plaintiff could argue that it does not clearly cover unauthorized use during exams, tests, or quizzes; AI-assisted work that the user edits; ghostwriting; or violations of employer policies that do not involve academic credit. The word "produced" is also ambiguous when a tool generates a draft that the user modifies. Meanwhile, EULA 4.1 repeatedly mentions "automation purposes," which could be read as inviting broad automation of academic work.
- **Suggested fix:** Keep the exact required clause, but add a broad catch-all: "You must not use the Extension in any way that violates the rules of any institution, employer, platform, or testing or assessment body." Add specific examples covering exams and graded assessments, unauthorized AI or automated assistance, and submitting content generated by another person or tool as the user's own. Qualify EULA 4.1 with "subject to Sections 5 and 6" (already present) and make the limitation visually prominent.

### 6. Consumer non-waiver needs to be stronger across the EULA
- **Clauses:** EULA 2.6, 5.1, 6.1–6.4, 10.3, 11.3–11.4, 12.1, 14.3, 15.3; Website 2.
- **Issue:** Alberta's Consumer Bill of Rights states that consumers cannot waive or release their rights under the Consumer Protection Act, even if a contract says they are waiving them. A plaintiff will argue that broad restrictions, the "solely responsible" wording in 5.1, unilateral changes, the indemnity, and the liability cap are void or unenforceable to the extent they operate as a waiver. The general carve-outs in 2.6, 10.3, 11.3, and 15.3 help, but some clauses could still be read as waivers in isolation.
- **Suggested fix:** Add a prominent consumer-rights clause near the start and repeat the non-waiver language in Sections 5, 6, 11, 12, and 14: "Nothing in this Agreement waives or releases any right or protection under the Consumer Protection Act (Alberta) or any other law that cannot be waived or released by contract." Have Alberta consumer counsel review the final document before any paid tier launches.

### 7. The CAD $0 liability cap for free users is a significant enforceability risk
- **Clauses:** EULA 10.1–10.3, 11.1–11.4; Website 3.
- **Issue:** The required cap is the amount paid in the 12 months preceding the claim, which is CAD $0 for a free extension. A plaintiff whose document was overwritten, delayed, or disrupted will argue that the cap and the lost-data exclusion are unconscionable, fail for lack of consideration, or cannot override statutory protections. The extension types directly into documents, so lost or altered work is a foreseeable harm. The gross-negligence carve-out in 11.3 helps but does not settle the issue.
- **Suggested fix:** Keep the required cap in the draft, but treat it as a business and legal risk decision. Obtain an enforceability opinion from Alberta counsel. Consider whether a modest minimum cap (for example, CAD $100) or insurance is appropriate if the instruction can be adjusted. Keep the backup and review warnings in 10.2. Make clear that nothing excludes liability for the developer's own breach, gross negligence, or willful misconduct.

### 8. The indemnity remains broad for individual consumers
- **Clauses:** EULA 12.1–12.3, 8.4.
- **Issue:** The user indemnifies the developer for claims arising from "your use of the Extension," which could include ordinary use of a defective extension. An individual consumer may argue that an uncapped indemnity is unconscionable or that it operates as a waiver of consumer rights. There is no reciprocal developer indemnity for intellectual-property claims or developer-caused losses.
- **Suggested fix:** Limit the indemnity to third-party claims and losses caused by the user's breach of the Agreement, misuse, violation of law or third-party rights, or Input Text. Keep the exception for developer breach, negligence, and willful misconduct. Add a duty to cooperate and a notice process. Consider a reciprocal IP indemnity if the product will be sold to businesses. Confirm enforceability for consumers.

### 9. Age restriction has no age gate and may be unrealistic
- **Clauses:** EULA 2.3; Privacy Policy 9.1.
- **Issue:** The documents require users to be at least 18, but the extension has no age gate and its likely audience includes students. A contract with a minor may be unenforceable against the minor. The privacy policy also says the extension is not directed to children under 18, which is inconsistent with a product that may be used in schools.
- **Suggested fix:** Either implement an age affirmation at first run and enforce the 18+ rule, or decide to allow minors with a parent or guardian's consent and obtain privacy counsel advice on consent, capacity, and children's privacy. Do not market to minors unless the consent and contract model is updated.

### 10. "Revocable" licence and termination notice need precise operation
- **Clauses:** EULA 3.1, 3.2, 13.2.
- **Issue:** The licence is described as revocable. Even with the cross-reference to Section 13, a plaintiff could argue that the developer may revoke at will or that the notice process is unclear because there is no account system. The cure period and immediate-termination exceptions also need to be workable if the only contact method is an in-extension notice.
- **Suggested fix:** Keep the phrase "revocable only as provided in Section 13." State that the developer may terminate only for the grounds listed, specify how notice is delivered, and clarify that discontinuing updates or support does not revoke a licence. Document the notice method before launch.

### 11. Paid-tier disclosures and cancellation rights are not yet included
- **Clauses:** EULA 9.1–9.2, 11.2, 13.3; Privacy Policy 6.5.
- **Issue:** The current extension is free. If a paid tier is launched, EULA 9.2 promises future disclosure but does not contain the required Alberta consumer transaction information. The Internet Sales Contract Regulation (Alta Reg 81/2001) requires specific pre-contract disclosure and delivery of a copy of the contract, and gives a seven-day cancellation right in specified circumstances for internet contracts over $50 where required disclosures are missed. The Consumer Protection Act also restricts negative-option billing and unfair practices. The liability cap and cancellation language will need to match the paid offer.
- **Suggested fix:** Before charging any fee, add checkout disclosures covering the supplier's legal name, address, telephone, and email; a description of the service; the itemized price and taxes; the billing period, renewal, and cancellation process; and the refund policy. Obtain express consent to each charge, send a copy of the contract, honor statutory cancellation rights, and provide a simple cancellation path. Update the EULA and Privacy Policy for payment and billing data before launch.

### 12. Continued use as acceptance of unilateral changes may not be enforceable
- **Clauses:** EULA 14.1–14.4; Privacy Policy 10.1–10.2.
- **Issue:** The current mechanism lets the developer revise the EULA and treat continued use after the effective date as acceptance. With no account system and no current website, notice may not reach users. For material changes, especially in a paid or ongoing consumer relationship, a court or regulator may require clearer notice and affirmative consent. The privacy policy makes a similar promise of notice for material changes.
- **Suggested fix:** For material changes, present an in-extension notice and require an affirmative click to accept the new version before further use. Give reasonable advance notice (for example, 30 days) except for urgent legal or security changes. Let users decline and uninstall; for paid users, explain any refund or end-of-term option. Keep an archive of prior versions and do not apply changes retroactively.

### 13. Choice of Alberta courts and law may not bind consumers outside Alberta
- **Clauses:** EULA 15.1–15.4; Privacy Policy 1.6; Website 1–5.
- **Issue:** An exclusive Alberta forum clause may be unenforceable against a consumer in another province or country, especially where mandatory consumer law gives the consumer a right to sue locally. The privacy policy addresses only Canadian privacy law. A Chrome extension can be installed worldwide, which raises Quebec language and privacy rules, EU/UK data protection rules, and United States state privacy and consumer laws. The website page has no governing-law, contact, or website-use terms.
- **Suggested fix:** Retain the non-waivable rights carve-out and consider making the Alberta forum non-exclusive for consumers, or state that consumers keep any mandatory right to bring a claim where they live. If the extension will be marketed outside Alberta, complete a market-by-market review and update the policy and EULA. If a website launches, add website terms or make clear that the page is only a product disclaimer and that the EULA governs the extension.

### 14. Local storage may still be treated as personal information under the developer's control
- **Clauses:** Privacy Policy 1.3, 2.1–2.3, 3.1–3.3, 4.2, 5.1–5.4, 7.1–7.5; EULA 8.2–8.3.
- **Issue:** The extension stores draft text in a developer-defined key and keeps it until cleared. Even though the developer cannot read it remotely, PIPEDA accountability and Alberta PIPA may treat information held in the extension's storage as under the organization's control. Saying only that the developer "does not collect" data could be attacked as misleading. The access and correction rights in Section 7 are also largely self-service because the developer has no copy.
- **Suggested fix:** Use precise language consistently: the extension stores data locally and does not transmit it to the developer or receive it. Treat local storage as personal information subject to the policy, and provide practical controls to view, export, correct, and delete it. Document in an internal privacy management file why local-only storage is under user control and how access requests will be answered. Do not tell the Chrome Web Store that no user data is stored.

### 15. Draft text is retained indefinitely with no automatic expiry
- **Clauses:** Privacy Policy 3.1, 5.4, 7.4, 8.1; EULA 8.2; repository `src/storage/api.ts` and `src/popup/App.tsx`.
- **Issue:** Draft text remains in `chrome.storage.local` until the user replaces or clears it, uninstalls the extension, or deletes the browser profile. There is no automatic expiry and no dedicated "Clear draft" button. The current deletion instruction asks the user to delete the text and wait about 250 milliseconds for autosave, which is not an obvious or reliable user experience. A privacy regulator could treat indefinite retention of arbitrary pasted text as excessive.
- **Suggested fix:** Add a clearly labelled "Clear draft" button that removes the saved draft immediately and confirms completion. Consider automatic deletion after successful typing (with an option to keep the draft) or a default retention period such as 24 hours or 7 days. State the retention rule in the policy and test that uninstall and clear operations actually remove the data.

### 16. Install-time consent may not be meaningful for sensitive draft text
- **Clauses:** Privacy Policy 4.2, 4.4, 5.3; EULA 8.3.
- **Issue:** The policy relies on installing and using the extension as consent to local storage, but the extension currently has no first-use notice that the draft is saved locally or persists after the popup closes. Draft text can include sensitive personal information. Implied consent may be insufficient for sensitive data, and the "where express consent is required" sentence in 4.2 is circular without a process.
- **Suggested fix:** Add a short, just-in-time notice on first use or before the first draft is saved: "TypePilot saves your draft and settings locally in this browser. Do not paste sensitive information unless you are authorized and have secured your device." Link to the Privacy Policy. Do not use pre-checked boxes. If the product later adds any optional feature, keep that consent separate from the core local-storage notice.

### 17. Support-email processing and cross-border notice remain incomplete
- **Clauses:** Privacy Policy 3.5, 5.4, 5.6, 6.3, 11.1.
- **Issue:** The policy says support communications may be held for up to 24 months and that an email provider may process them outside Canada, but the provider, location, and safeguards are not identified. PIPEDA makes the developer accountable for service providers, and Alberta PIPA has a notice requirement where a service provider is outside Canada. A 24-month retention period is also not explained.
- **Suggested fix:** Confirm the email provider and storage location before launch, put a written confidentiality and security agreement in place, and add the provider to the policy or give the required cross-border notice. Tie retention to a stated purpose (for example, 24 months after the support matter closes) and delete earlier when no longer needed. Provide a monitored privacy email address and a documented process for access and deletion requests.

### 18. Breach response and Privacy Officer accountability are not operationalized
- **Clauses:** Privacy Policy 5.5, 11.1–11.2; EULA 8.3.
- **Issue:** The policy promises breach reporting and names a Privacy Officer only through placeholders. PIPEDA requires organizations to keep a record of every breach of security safeguards involving personal information under their control for 24 months, and Alberta PIPA requires reporting to the Information and Privacy Commissioner where there is a real risk of significant harm. The current documents do not show who does this, how incidents are logged, or how vendors are covered.
- **Suggested fix:** Appoint and name the Privacy Officer. Adopt a short written incident-response procedure covering detection, containment, risk assessment, notification to the OPC and OIPC, individual notice, and the 24-month breach register. Include support-email and future-vendor breaches. Review the procedure before launch and after any new data feature.

### 19. The primary Canadian privacy law is not settled
- **Clauses:** EULA 8.3; Privacy Policy 1.4, 7.1–7.6, 9.1, 11.2, 12, 13.
- **Issue:** The documents say PIPEDA and Alberta PIPA apply "where applicable," but do not determine which law governs the developer's operations. Alberta PIPA applies to private-sector organizations in Alberta, including an individual acting in a commercial capacity. PIPEDA may also apply to extra-provincial or international commercial activity. The overlap affects which regulator receives complaints and how access requests are handled. The documents also do not address other provinces or countries.
- **Suggested fix:** Obtain a written applicability opinion from Alberta privacy counsel and complete a data map. State the primary law clearly if counsel confirms it, while keeping both PIPEDA and PIPA rights commitments where appropriate. Assess Quebec, British Columbia, EU/UK, and United States obligations if the extension is marketed there. Review the age of consent and children's provisions if minors may use the product.

### 20. Chrome Web Store data disclosures and permission justifications are not ready
- **Clauses:** EULA 7.2; Privacy Policy 3.4, 4.4, 6.2; `public/manifest.json`.
- **Issue:** The extension requests `storage`, `activeTab`, `debugger`, and host access to `https://docs.google.com/*`. The `debugger` permission is powerful and triggers a browser warning. The Chrome Web Store requires a publicly hosted privacy policy and accurate answers about data collection, use, and storage, including the Limited Use certification. There is no public privacy-policy URL in the repository, and the current policy's emphasis on "no collection" must be reconciled with local storage of draft text in the Developer Dashboard disclosures.
- **Suggested fix:** Before submission, host the Privacy Policy and EULA at stable public URLs, enter the privacy-policy URL in the Chrome Web Store listing, complete the data-practice and Limited Use disclosures, and prepare a plain-language justification for `debugger`, `activeTab`, and the Google Docs host permission. Confirm the current build contains no remotely hosted code. Explain the debugging notice in the listing and popup.

### 21. Future features will invalidate the current local-only statements
- **Clauses:** Privacy Policy 1.7, 2.2, 3.7, 4.3, 5.1, 6.2, 6.5; EULA 8.2, 9.2.
- **Issue:** The product plan includes an AI sidebar that embeds third-party chat services, a bring-your-own-key API section, a hosted paid inference backend, accounts, billing, and calibration profiles. Those features would transmit prompt text, API keys, chat content, account data, and payment data to third parties and likely across borders. Launching any of them under the current policy would make the "local-only" and "no third-party sharing" statements false. API keys are especially sensitive.
- **Suggested fix:** Treat every feature that touches the network as requiring a privacy impact assessment, an updated Privacy Policy and EULA, Chrome Web Store disclosure updates, and explicit consent before launch. Map each data flow, list providers and locations, set retention and deletion rules, and state whether user content is used for model training. Use a secure credential flow for API keys; plain `chrome.storage.local` is not encrypted, so do not treat it as secure storage. Never log API keys. Do not rely on this version of the policy for any future release without review.

### 22. README, manifest, and marketing conflict with the legal documents
- **Clauses:** EULA 4.1, 10.2; Website 1–2; `README.md` disclaimer; `public/manifest.json` description.
- **Issue:** The README describes the extension as "experimental" and "for UI automation testing, accessibility research, and human-computer interaction modeling" and says it is "for educational and testing purposes only." The manifest says it "Types text into Google Docs like a human." The EULA and website instead describe workflow efficiency, internal business use, and general automation, with a commercial roadmap. A plaintiff could use the inconsistency to argue misleading representations, ambiguity about the licence scope, or that the developer knew the tool was used for testing academic or platform rules.
- **Suggested fix:** Update the README disclaimer, manifest description, Chrome listing, screenshots, landing page, and all marketing to match the final EULA and website. Remove "testing only" if commercial use is intended. Add links to the legal documents. Remove any unverified claims about avoiding detection or passing AI detectors.

### 23. Third-party licence notices are missing
- **Clauses:** EULA 3.5, 16.1; `package.json`.
- **Issue:** The extension bundles React and ReactDOM (and their dependencies), which use the MIT licence and require the copyright and permission notice to be included in distributions. The EULA points to `[THIRD-PARTY NOTICES URL]`, but no notice file or public URL exists. Some build output can strip or minify comments containing notices.
- **Suggested fix:** Generate a `THIRD-PARTY-NOTICES` file covering every bundled dependency, include the required licence texts, and make it available in the extension or at a live URL. Verify the production build preserves required notices. Update the file whenever dependencies change.

### 24. Accessibility and privacy claims need substantiation
- **Clauses:** EULA 4.1, 4.3, 10.2; Website 1; README.
- **Issue:** "Accessibility" and "privacy" are prominent selling points, but the extension has no accessibility conformance testing and the "privacy" benefit is local storage, not anonymity. A regulator or plaintiff could treat unsubstantiated accessibility or privacy claims as misleading advertising under Alberta consumer protection law, especially if the product is marketed to people with disabilities or students.
- **Suggested fix:** Keep the clarifications in EULA 4.3 and Website 1 ("not a medical device or certified accessibility product" and "does not make your use anonymous or undetectable"). Do not claim compliance with WCAG or any accommodation standard unless tested and documented. Describe privacy precisely as local-only storage. Keep marketing claims factual and tied to demonstrated features.

### 25. No website exists; the website disclaimer is not publishable as-is
- **Clauses:** Website 4, 5; Privacy Policy 1.6–1.7, 3.6, 10.2; EULA 1.8, 14.1, 16.5.
- **Issue:** The website page contains bracketed `[EULA URL]` and `[PRIVACY POLICY URL]` placeholders and there is no landing website. The page currently has 226 words (within the 200–300 word requirement), but it cannot be published until the links work and the page is hosted with the EULA and Privacy Policy. If the site later adds analytics, contact forms, or cookies, it will also need a website privacy or cookie notice. If no website launches, this file is a template and should be recorded as such.
- **Suggested fix:** Host the EULA and Privacy Policy at stable public URLs first, then replace the placeholders and publish the page with a footer link to both documents. If the site will use analytics or forms, add a website privacy notice and cookie disclosure before collecting anything. Recheck the final rendered word count stays between 200 and 300 words. If no website exists, keep this file out of the public package and note that it is pending.

### 26. The website disclaimer's "no responsibility" wording is not absolute
- **Clauses:** Website 2, 4, 5; EULA 2.6, 10.3, 11.3.
- **Issue:** Website section 2 says the developer accepts no responsibility for academic dishonesty or policy violations. The "to the maximum extent permitted by law" qualifier helps, but an absolute disclaimer cannot protect the developer from its own misconduct, inducement of breach, or non-waivable consumer rights. The page also lacks a contact email and a visible non-waiver reference, even though it links to the EULA.
- **Suggested fix:** Keep the "to the maximum extent permitted by law" wording, add a sentence that nothing on the page limits rights that cannot be limited by law, and add a contact email. Keep "not legal advice" as written. Have Alberta counsel review the page when the final URL and website context are known. Do not let the short page contradict the full EULA.

### 27. Notice and contact mechanics are incomplete without an account or website
- **Clauses:** EULA 14.2, 16.4, 16.5; Privacy Policy 10.2.
- **Issue:** The EULA and Privacy Policy allow notice by posting in the extension or on the website, but there is no website, and a user is not required to provide an email address. Notices of material changes, assignment, or termination may never reach the user. A plaintiff could argue that the developer failed to give contract or privacy notice.
- **Suggested fix:** Specify a concrete notice method that works now: an in-extension modal that requires acknowledgment, plus release notes. Add a public legal-notices page or a versioned document URL as part of the EULA/Privacy Policy hosting. For material changes, require affirmative acceptance as noted in Issue 12. Record the notice method in the internal launch checklist.

### 28. The website page and EULA may conflict once a website launches
- **Clauses:** Website 1–5; EULA 16.1.
- **Issue:** EULA 16.1 makes the EULA and Privacy Policy the entire agreement about the extension. If the landing website later has separate website terms, cookies, or acceptable-use rules, the relationship between those terms and the EULA is unclear. The current short page only summarizes product disclaimers; it is not a full set of website terms of use.
- **Suggested fix:** If a website launches, either treat the page as a product disclaimer that links to the EULA or adopt separate website terms covering website use, intellectual property, acceptable use, cookies, liability, and governing law. State the order of precedence between the website terms and the EULA. Keep the landing page within the 200–300 word limit by linking to a longer terms page if needed.

## Pre-publication checklist

1. Replace every bracketed placeholder and every `[REVIEW]` tag after Alberta counsel review.
2. Resolve `License.md` and add third-party notices.
3. Link the popup terms notice to hosted EULA/Privacy Policy/Disclaimer copies and store the accepted version with the exact acceptance sentence.
4. Add "Clear draft" and decide on automatic draft expiry.
5. Host the EULA and Privacy Policy at public URLs; complete Chrome Web Store privacy disclosures.
6. Update README, manifest, marketing, and product notes to match the final legal position; remove evasion-related language.
7. Before any paid tier or network feature, update the EULA and Privacy Policy and complete a privacy impact assessment.
