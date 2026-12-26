# TypePilot Privacy Policy

**Effective Date:** December 21, 2026  
**Last Updated:** December 21, 2026  
**Version:** 1.0

## 1. Definitions and Scope

1.1 "Developer", "we", "us", and "our" mean [DEVELOPER LEGAL NAME], carrying on business as TypePilot, with a mailing address at [MAILING ADDRESS], Alberta, Canada.

1.2 "Extension" means the TypePilot Chrome browser extension, including its software, user interface, updates, and documentation.

1.3 "Personal Information" means information about an identifiable individual, as defined under applicable privacy law. It includes Input Text that contains personal information.

1.4 "PIPEDA" means the Personal Information Protection and Electronic Documents Act (Canada). "PIPA" means Alberta's Personal Information Protection Act.

1.5 "Privacy Officer" means the person designated by the Developer to be accountable for privacy compliance, reachable at [PRIVACY EMAIL].

1.6 This Policy applies to the current TypePilot Extension. It does not apply to Google Docs, Google Chrome, the Chrome Web Store, or any other third-party service. Those services handle personal information under their own privacy policies.

1.7 The current release is local-only in the sense that it stores data only in local browser storage and does not use a Developer-operated server or backend. If the Developer launches a website or adds features that collect or transmit additional information, this Policy will be updated and any required notice or consent will be provided before that collection or transmission begins. [REVIEW] Add a separate website privacy notice if a landing website is launched.

## 2. Summary

2.1 The current Extension stores your draft text and typing settings in local browser storage on your device. Other than typing Input Text into the Google Docs document you select, it does not send that information to the Developer or to any third party controlled by the Developer.

2.2 The current Extension has no user accounts, advertising, analytics, tracking pixels, telemetry, payment processing, or network-based AI features. The Developer does not sell Personal Information.

2.3 The Developer does not have remote access to the draft text or settings stored in your browser.

## 3. Information the Extension Handles

3.1 Draft text. The Extension stores the text you enter or paste into its popup as your draft. This is the entire text you intend to type, including any personal information it contains. The draft is stored in your browser's local extension storage under the key `typepilot.draft`. It is saved automatically about 250 milliseconds after you change it. The Extension uses the draft only to display it in the popup and to type it into the Google Doc you choose. The Developer does not receive it.

3.2 Typing settings. The Extension stores your settings under the key `typepilot.settings`. Those settings include the selected profile ID, minimum and maximum words per minute, error rate, pause frequency, correction rate, and delivery mode. The Extension uses these settings only to control how it types. The Developer does not receive them.

3.3 Session status and statistics. While the Extension runs, it holds session information in memory. This includes the typing state, status message, delivery mode, total characters, characters typed, words typed, mistakes generated, corrections performed, session duration, and effective words per minute. The Extension uses this information to show progress and results in the popup. It is not intentionally saved to persistent storage and is cleared when the relevant browser process ends.

3.4 Google Docs page access. When you start typing, the Extension checks the active tab's address to confirm that it is a Google Docs document. It reads page elements only to locate and focus the Google Docs editor. It uses Chrome's debugger permission to send typing input and detaches when typing ends or stops. The Extension does not collect, store, or transmit the existing content of your Google Doc or your browsing history. Chrome shows a debugging notice while the debugger is attached.

3.5 Support communications. If you contact the Developer by email or another support channel, the Developer receives the information you choose to provide, such as your email address, name, message, and attachments. The Developer uses that information to respond to you, maintain support records, protect legal rights, and comply with law. The Extension does not send support communications automatically.

3.6 Website. The Developer does not currently operate a public landing website for the Extension. If a Website is launched, it may collect standard server logs, contact form information, or analytics data. The Developer will provide a website privacy notice and update this Policy before any such collection begins. [REVIEW] Confirm whether a Website exists, and add website-specific disclosures if it is launched.

3.7 Information not collected through the Extension. The Extension does not request or automatically collect account credentials, passwords, payment card information, precise location, contacts, browsing history, advertising identifiers, or analytics data. If you paste any such information into your draft, it is stored locally as described in Section 3.1. Google and Chrome may independently process information about extension installation or browser use under their own policies.

3.8 Information about other people. If you enter Personal Information about another person in your draft, you are responsible for having the authority or consent required to handle that information.

## 4. Purposes and Consent

4.1 Purposes. The Developer handles the information described in Section 3 for the following purposes:

(a) to provide the typing function and type Input Text into the document you select;

(b) to remember your draft and settings between sessions;

(c) to display progress, statistics, and error messages in the popup;

(d) to maintain the security and proper operation of the Extension;

(e) to respond to support and privacy requests; and

(f) to comply with legal obligations and protect legal rights.

4.2 Consent. By installing and using the Extension, you consent to the local storage and handling described in this Policy. Entering or pasting text into the Extension directs the Extension to store and use that text as described in this Policy. Sending a support message constitutes consent to the handling described in Section 3.5. Where applicable law requires express consent, the Developer will rely on a clear affirmative action.

4.3 Limits on use. The Developer does not use Personal Information for advertising, profiling, credit decisions, training artificial intelligence models, or any purpose unrelated to the Extension. The Developer does not sell Personal Information.

4.4 Chrome Web Store Limited Use. The Extension uses information obtained through Chrome APIs and permissions only for its single purpose of typing user-provided text into Google Docs. The Extension's use of that information complies with the Chrome Web Store User Data Policy, including the Limited Use requirements. The Extension does not use or transfer user data for unrelated purposes, for advertising, for creditworthiness determinations, or for sale.

## 5. Storage, Access, Security, and Retention

5.1 Storage location. Draft text and settings are stored in `chrome.storage.local` in your Chrome profile on your device. The Extension does not use Chrome sync for this data, and the Developer does not store it on a server.

5.2 Who can access it. The Developer has no remote access to the stored draft or settings. The Extension's own code can access its local storage. Chrome isolates extension storage from other extensions in ordinary operation, but anyone with access to your device, unlocked browser profile, or administrative tools may be able to access the data. You are responsible for securing your device and browser profile.

5.3 Security. The Extension is designed to minimize data handling by keeping draft text and settings local and by making no independent network requests in the current release. The Extension does not encrypt the stored draft or settings. Protection depends on your device, operating system, and Chrome profile security. Do not enter highly sensitive information unless you are authorized to do so and have adequate safeguards in place.

5.4 Retention. Draft text remains in local storage until you replace or clear it, uninstall the Extension, clear the Extension's storage, or delete the browser profile. The current release has no automatic expiry for drafts. Settings remain until you change them, uninstall the Extension, clear the Extension's storage, or delete the browser profile. Session status and statistics remain in memory only until the relevant browser process ends. Support communications are retained for up to 24 months after the last communication, unless a longer period is required by law or to address a legal claim. [REVIEW] Consider adding automatic draft expiry or a clear-draft control to meet data minimization and retention expectations.

5.5 Breach response. If the Developer becomes aware of a breach of Personal Information under its control that creates a real risk of significant harm, the Developer will report to the Office of the Privacy Commissioner of Canada or the Office of the Information and Privacy Commissioner of Alberta as required, notify affected individuals as required, and keep records of the breach as required by applicable law. The Developer will also take reasonable steps to contain and address the breach.

5.6 Cross-border processing. The current Extension does not transfer draft text or settings across borders. If you send a support email, the Developer's email provider may process or store that message outside Canada. The Developer will use reasonable safeguards and will provide any notice required by Alberta PIPA for service providers located outside Canada. [REVIEW] Confirm the email provider, storage location, and contractual safeguards before launch.

5.7 Google Docs. When you use the Extension, Input Text is entered into the Google Doc you select. Google processes that document under Google's own terms and privacy policy. This entry is the typing function you request. The Developer does not separately send the document or Input Text to Google, and the Developer does not receive it.

## 6. Disclosure and Third-Party Sharing

6.1 No sale or marketing sharing. The Developer does not sell, rent, or trade Personal Information. The Developer does not share Personal Information with advertisers, data brokers, or affiliates.

6.2 Current release. Other than entering Input Text into the Google Docs document you select as described in Section 5.7, the current Extension does not transmit Personal Information to the Developer or to any third party controlled by the Developer.

6.3 Limited exceptions. The Developer may disclose Personal Information:

(a) to service providers that help operate email or support, subject to confidentiality and security obligations;

(b) when required by law, court order, or a lawful government request;

(c) when reasonably necessary to protect the rights, safety, security, or property of the Developer or others, or to investigate suspected misuse; or

(d) in connection with a merger, acquisition, financing, sale of assets, or corporate reorganization, subject to applicable law. [REVIEW] Confirm the email service provider and add it to this Policy if it will receive support communications.

6.4 Google and Chrome. Google and Chrome may process information about your browser, extension installation, or Google Docs use under their own policies. The Developer does not control those practices.

6.5 Future features. If the Developer adds accounts, cloud sync, payment processing, analytics, artificial intelligence features, provider integrations, or any network transmission, the Developer will update this Policy and obtain any required consent before collecting, using, or disclosing additional Personal Information.

## 7. Your Privacy Rights

7.1 Access. You may request access to Personal Information the Developer holds about you. You can view your draft and settings directly in the Extension at any time. The Developer does not hold your local extension data and cannot retrieve it remotely. For Personal Information the Developer does hold, such as support communications, contact the Privacy Officer at [PRIVACY EMAIL].

7.2 Correction. You can correct your draft or settings directly in the Extension. If you believe Personal Information the Developer holds about you is inaccurate or incomplete, contact the Privacy Officer at [PRIVACY EMAIL] to request a correction.

7.3 Withdrawal of consent. You may withdraw consent at any time, subject to legal or contractual restrictions and reasonable notice. You can withdraw consent to local storage by deleting your draft, uninstalling the Extension, clearing its storage, or deleting your browser profile. For support communications, contact the Privacy Officer to request withdrawal of consent or deletion. If you withdraw consent, you may no longer be able to use the Extension. Withdrawal does not affect processing that already occurred or processing required by law.

7.4 Deletion. You can delete your draft by removing the text in the popup and allowing the autosave to complete. You can remove the Extension and its local storage through Chrome's extension settings. Chrome normally removes extension data when you uninstall the Extension. You can request deletion of support communications by contacting the Privacy Officer.

7.5 How to make a request. Send access, correction, deletion, or withdrawal requests to [PRIVACY EMAIL] or [MAILING ADDRESS]. The Developer may ask for enough information to verify your identity. The Developer will respond within 30 days after receiving a request, or within any longer period permitted by law with notice to you. The Developer may charge a fee only where permitted by law and will provide an estimate before doing so.

7.6 Complaints. If you have a concern about how the Developer handles Personal Information, contact the Developer first. You may also file a complaint with the Office of the Privacy Commissioner of Canada or the Office of the Information and Privacy Commissioner of Alberta. Contact details are in Section 12.

## 8. Your Choices and Controls

8.1 Clear draft. Delete the text in the Extension popup. The empty draft will be saved automatically about 250 milliseconds after the change. [REVIEW] Consider adding an explicit "Clear draft" button for clarity and accessibility.

8.2 Change settings. You can change your typing settings or switch profiles in the popup at any time. The new settings replace the stored settings.

8.3 Uninstall. To remove the Extension and its local data, open `chrome://extensions`, locate TypePilot, and select Remove. You can reinstall the Extension later.

8.4 Limit sensitive data. Do not paste passwords, payment card numbers, government identification numbers, health information, or other people's personal information unless necessary and authorized.

## 9. Children's Privacy

9.1 The Extension is not directed to children under 18. The Developer does not knowingly collect Personal Information from children through the Extension. If you believe a child has used the Extension, you can delete the local draft and uninstall the Extension. You may also contact the Privacy Officer.

## 10. Changes to this Policy

10.1 The Developer may update this Policy to reflect changes in the Extension, law, or privacy practices. The updated Policy will be posted with a new effective date.

10.2 For material changes, the Developer will provide reasonable notice before the change takes effect. Notice may be provided in the Extension, on the Website, in release notes, or by email if the Developer has your email address. If a change requires consent under applicable law, the Developer will request consent before applying the change. If you do not agree to a change, you should stop using the Extension and uninstall it. [REVIEW] Confirm the notice workflow for users when there is no account or website.

## 11. Contact and Privacy Officer

11.1 Privacy questions and requests should be sent to:

Privacy Officer  
[DEVELOPER LEGAL NAME]  
[MAILING ADDRESS]  
Email: [PRIVACY EMAIL]

11.2 The Privacy Officer is responsible for the Developer's compliance with this Policy, PIPEDA where it applies, and Alberta PIPA where it applies. [REVIEW] Fill in the Privacy Officer's name, role, mailing address, and a monitored email address before publication.

## 12. Regulatory Contacts

12.1 Office of the Privacy Commissioner of Canada  
30 Victoria Street  
Gatineau, Quebec K1A 1H3  
Toll-free: 1-800-282-1376  
Phone: 819-994-5444  
Website: https://www.priv.gc.ca

12.2 Office of the Information and Privacy Commissioner of Alberta  
410-9925 109 Street NW  
Edmonton, Alberta T5K 2J8  
Phone: 780-422-6860  
Toll-free in Alberta: 1-888-878-4044  
Website: https://oipc.ab.ca

## 13. Effective Date

13.1 This Policy is effective on December 21, 2026.
