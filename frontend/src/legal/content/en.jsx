// =============================================================================
// English policy text. The other 7 language files must say the same thing.
// Facts come from the code (checked November 2026):
//   data stored: backend/src/models/User.js, Session.js, Feedback.js,
//     ExerciseResource.js, CustomExercise.js; files in Cloudflare R2 (storage/fileStore.js)
//   admin physio view: GET /api/admin/physio/:id (counts only, no patient data)
//   browser storage: src/api.js, src/i18n/messages.js, StorageNotice.jsx
//   camera frames are analysed on the device (src/pose/); only numbers are sent
// =============================================================================

import { Link } from 'react-router'
import { BUSINESS as B, PLANS, POLICY as P, mailto } from '../business'

const planLabel = (plan, i) =>
  plan.maxPatients ? `Up to ${plan.maxPatients} patients` : `More than ${PLANS[i - 1].maxPatients} patients`

export default {
  privacy: {
    title: 'Privacy policy',
    Body: () => (
      <>
        <p>
          This policy explains what personal data {B.name} (&ldquo;we&rdquo;), based in {B.country}, collects,
          why, who can see it, and your choices. For any privacy question or request, email {mailto(B.privacyEmail)}.
        </p>

        <h2>What we collect</h2>
        <ul>
          <li><b>Your account:</b> name, email address, whether you are a patient or a physiotherapist, and your password. We store the password only as a one-way hash, never the password itself.</li>
          <li><b>Password reset:</b> if you use &ldquo;Forgot password&rdquo;, we email you a one-time link. We store only a scrambled (hashed) version of its code, and the link expires after 30 minutes.</li>
          <li><b>Physiotherapists:</b> a public ID (like PT-ABC234) that we create to identify you; you also write it in the note of your Whish payments. Patients join you with an invite, not with this ID.</li>
          <li><b>Patients:</b> which physiotherapist you have linked to, and the exercises they assign you: exercise, side, angles, safe range, number of repetitions, when to stop, and their confirmation that you are cleared for the exercise.</li>
          <li><b>Exercise results:</b> for each session, the exercise and side, the plan at that time, the furthest angle reached in each repetition and whether it reached the target, the number of repetitions, an optional pain score, and the date and time.</li>
          <li><b>Technical data:</b> your IP address is held briefly in the server&rsquo;s memory to limit how many requests one connection can make. It is not saved in our database. Our hosting providers may keep their own server logs.</li>
          <li><b>Billing (physiotherapists and institutions only):</b> the details needed to invoice you and record your payments. Payments are made directly to us, outside the app; we never see or store card numbers in the app.</li>
          <li><b>Physiotherapist verification:</b> photos or scans you upload of your ID or passport (front and back), a live selfie holding your ID, your OPTL card (front and back) and current dues receipt, your degree or equivalence, and proof of your workplace; optionally insurance and training certificates. We also store your phone number, practice region (also used for financial aid requests), clinic name, the languages you treat in, and the review decision.</li>
          <li><b>Financial aid (physiotherapists who apply):</b> the aid tracks you choose and their documents: income declaration and proof, municipality or mokhtar letter, graduation dates, displacement, damage or injury evidence, pledge or sponsor letters, and the decision.</li>
          <li><b>Payments:</b> the plan you choose, the Whish Money transfer reference you enter, the amount, and until when you have paid.</li>
          <li><b>Pain and incidents:</b> after a session, patients can rate their pain from 0 to 10 and describe a problem. Your physiotherapist sees it with the session.</li>
          <li><b>Your region (patients, optional):</b> when signing up, a patient can choose their region. We use it to show that region first on the Physiotherapists page; physiotherapists do not see it. To change or remove it, email {mailto(B.privacyEmail)}.</li>
          <li><b>Waitlist (patients, optional):</b> if you join the waitlist, we keep the date you joined and when we last emailed you, and we use your region and email address to tell you when a physiotherapist there is taking new patients. We may tell physiotherapists how many people are waiting in each region, never who they are. You leave the list when you connect with a physiotherapist, or at any time in the app or with the link in our email.</li>
        </ul>
        <p>Exercise plans and results are <b>health data</b>. We only use them to run the service for you and your physiotherapist.</p>

        <h2>Programs, messages and reminders</h2>
        <ul>
          <li><b>Programs.</b> Every version of your program your physiotherapist publishes: the exercises, sets, rest, instructions, planned days, dates and breaks, and whether you have opened it. Old versions are kept so that past results stay with the program they were done with.</li>
          <li><b>After an exercise.</b> How it ended, how often and how long the camera lost sight of you, whether it was measured by camera or logged by hand and, only if you answer, how hard it was and what got in the way. If you skip a day, we keep the date and the reason you choose.</li>
          <li><b>Messages.</b> What you and your physiotherapist write to each other, and when it was sent and seen. If you disconnect, you keep your messages and they can no longer open them.</li>
          <li><b>Reviews.</b> When your physiotherapist marked one of your reports as seen or handled.</li>
          <li><b>Physiotherapists’ private notes and templates.</b> Notes about a patient can be read in the app only by the physiotherapist who wrote them. Patients can ask us about them at the address above. Program templates hold no patient details.</li>
          <li><b>Your personal goal and display choices.</b> Only you see them.</li>
          <li><b>Reminders.</b> Notifications are off until you turn them on. We then keep the times and time zone you choose, an address your browser creates for each device, and which reminders were sent, so that none is sent twice. Notifications travel through your browser maker’s service (such as Google, Apple, Mozilla or Microsoft). They only say that there is something new: no name, exercise or health detail. Turning them off or logging out removes that device.</li>
        </ul>

        <h2>What we do not collect</h2>
        <ul>
          <li><b>No video or photos of your exercises.</b> The camera image is analysed on your own device to measure the angle of your joint. It is never uploaded or saved. Only the results and reports listed above are sent.</li>
          <li><b>No tracking.</b> {B.name} has no analytics, advertising or social-media trackers, and sets no cookies. See <Link to="/cookies">Cookies and storage</Link>.</li>
          <li>We do not sell your data or use it for advertising.</li>
        </ul>

        <h2>Who can see your data</h2>
        <ul>
          <li><b>Your physiotherapist</b>, once you link to them: your name, email address, assigned exercises, your exercise results, your messages to each other, the problems, pain, questions and skipped days you report, and a list of what needs their review. They see every result from the time you are linked to them; of the results from before that, only those among your 50 most recent. If you remove your physiotherapist, they can no longer see any of your data in {B.name}, and your assigned exercises are cleared.</li>
          <li><b>Patients</b> who open a physiotherapist&rsquo;s invite see that physiotherapist&rsquo;s name and ID.</li>
          <li><b>Service providers</b> that run the service for us: Vercel (hosts the website), Render (runs our server), our private MongoDB database, OpenRouter (runs the AI assistant, see below), Cloudflare R2 (private storage for uploaded documents, photos and videos), and our email provider (sends the app’s emails, such as password resets, and forwards feedback messages to our team). They may only use the data to provide their service to us.</li>
          <li>Authorities, only where the law requires us to share it.</li>
          <li><b>Our review team</b> sees physiotherapists&rsquo; verification and aid documents, only to decide on them. With your consent we may check them with the Order of Physiotherapists (OPTL) or the issuer, and audit about 10% of approved aid files each quarter.</li>
          <li><b>Logged-in patients</b> see the name, region, clinic, languages and verified badge of physiotherapists who choose to be listed in the directory.</li>
        </ul>

        <h2>Physiotherapists page, ratings and featuring</h2>
        <ul>
          <li><b>Public profiles.</b> A verified physiotherapist who agrees to be listed shows logged-in patients their name, photo, title, region and area (never a street address), clinic and optional clinic address and map link, years of experience, specialties, languages, short bio, home visits and online follow-up, average rating and the patients&rsquo; notes they choose to feature. Their phone number is shown only as a WhatsApp button, and only if they switch it on. They can change or hide all of this at any time.</li>
          <li><b>Profile photos</b> are cropped and made smaller on the physiotherapist&rsquo;s device, then kept in our private storage. They are shown through a link that changes with every new photo, and deleted when replaced or removed. Our review team can remove a photo that breaks our rules.</li>
          <li><b>Ratings and notes.</b> A patient can rate a physiotherapist after a completed session with them. The stars count in that physiotherapist&rsquo;s public average (shown from {P.minRatings} ratings). A note is shown to logged-in patients with the patient&rsquo;s first name and initial, or as &ldquo;Anonymous&rdquo;, as the patient chooses, and is featured on the profile only if the patient agreed. We never show or send a patient&rsquo;s email address. A rating stays if the patient later removes that physiotherapist; the patient can edit or delete it at any time.</li>
          <li><b>Rating emails.</b> The physiotherapist gets an email for each new or changed rating with the stars, the note and the patient&rsquo;s display choice, in the app language they use. We store that language with each account so emails reach people in their language.</li>
          <li><b>Reports.</b> When someone reports a note, our review team sees the note, the reason and who reported it, only to decide whether to keep it, hide it or remove the rating.</li>
          <li><b>Featuring payments.</b> For a featured listing we keep the region, the number of days, the amount, the Whish transfer reference and the dates, like plan payments.</li>
        </ul>

        <h2>Feedback, exercise videos and our review team</h2>
        <ul>
          <li><b>Feedback.</b> When you send us feedback (a problem, an idea, a comment or a request for help), we keep your message, its type, whether you are a patient or a physiotherapist, the date, our team&rsquo;s reply and whether it is handled. Our review team reads it to answer you and improve {B.name}. We keep it while your account is open. We also email your message, with your name, email address and account type, to our team’s inbox so they can answer you.</li>
          <li><b>AI assistant.</b> The assistant in the Help tab is optional. When you use it, your messages, your first name, whether you are a patient or a physiotherapist, and your app language are sent through OpenRouter to an AI model provider (the model can change), which may be outside your country. Free models may keep what you type or use it to improve their models, so please do not type health details, passwords or other personal information. We do not store the conversation on our server; your browser keeps it only until you close the tab. Answers are written by AI and can be wrong. If you pass a question to our team, it is handled as feedback.</li>
          <li><b>AI exercise builder (physiotherapists).</b> If a physiotherapist asks the AI to draft an exercise, the description they type and their app language are sent through OpenRouter to an AI model provider, in the same way and with the same limits as the assistant above. Physiotherapists are asked not to type patient names or health details. We keep only the exercise the physiotherapist checks and saves, not the description.</li>
          <li><b>Exercise videos, photos and links.</b> A physiotherapist can add to an exercise videos (recorded in the app or uploaded, up to 50 MB), photos, PDFs and links. Only that physiotherapist&rsquo;s patients see them. Files are kept in our private storage and deleted when the physiotherapist removes them. Physiotherapists may only film patients with their consent.</li>
          <li><b>YouTube.</b> When a page shows a YouTube video, your browser loads it from YouTube&rsquo;s privacy-enhanced service (youtube-nocookie.com), so Google receives your IP address and browser details. Once you play it, YouTube may store items in your browser under Google&rsquo;s own privacy policy. Uploaded clips do not use YouTube.</li>
          <li><b>Vimeo.</b> When a page shows a Vimeo video, your browser loads it from Vimeo&rsquo;s player with tracking turned off (dnt=1), so Vimeo receives your IP address and browser details under its own privacy policy. Other links open the other site in a new tab, under that site&rsquo;s own rules.</li>
          <li><b>Exercises made by physiotherapists.</b> A physiotherapist can create their own exercises (name, instructions, angles and body-model positions). Only they can see and assign them, unless they suggest one for the shared list; our review team then sees it to decide.</li>
          <li><b>Our review team&rsquo;s physiotherapist view.</b> To handle verification, subscriptions, financial aid and support, our review team sees each physiotherapist&rsquo;s account in one place: profile, verification, plan and payments, aid, documents, and how many patients and own exercises they have. It shows only counts, never patients&rsquo; names or results.</li>
          <li><b>Account decisions.</b> If our team bans an account or changes a subscription by hand, we keep the date, the reason and who decided. A banned physiotherapist cannot log in and is hidden from patients.</li>
        </ul>

        <h2>Why we use it (legal basis)</h2>
        <ul>
          <li>Account and billing details: to provide the service you signed up for.</li>
          <li>Health data (exercise plans and results): with your explicit consent, given when you create a patient account. You can withdraw it at any time by removing your physiotherapist or asking us to delete your account. Withdrawing does not affect use before that.</li>
          <li>IP address for rate limiting: to keep the service secure and available.</li>
          <li>Feedback, account decisions and review records: to answer you, keep the service safe and apply our Terms.</li>
          <li>AI assistant: to answer the questions you choose to ask it (optional; you can always message our team instead).</li>
        </ul>
        <p>We follow Lebanon&rsquo;s Law No. 81 of 2018 on electronic transactions and personal data, and, for users in the European Union, the General Data Protection Regulation (GDPR).</p>

        <h2>Where your data is stored</h2>
        <p>Our servers and database may be located outside your country. Where the law requires it, we use appropriate safeguards for these transfers.</p>

        <h2>Spoken feedback</h2>
        <p>The exercise coach speaks short phrases (such as &ldquo;Good&rdquo;). In English, French, Spanish and Italian these are computer-generated recordings stored on our website. In the other languages, or if a recording cannot play, the coach uses your browser&rsquo;s built-in text-to-speech. Some browsers use an online voice service from the browser maker for this. The phrases are the same for everyone and contain no personal data.</p>

        <h2>How long we keep it</h2>
        <p>We keep your account and results while your account is open. When you ask us to delete your account, we delete it and its results within {P.deletionDays} days, except records the law requires us to keep (such as invoices).</p>
        <p>Verification and aid documents are kept while your account is open, so we can re-check them yearly and audit aid. When an aid period ends, we delete its documents within 12 months unless an audit or dispute needs them.</p>

        <h2>Your rights</h2>
        <p>You can ask to see the data we hold about you, correct it, delete it, receive a copy, or object to or restrict its use. To make a request, including closing your account, email {mailto(B.privacyEmail)}. We answer within {P.deletionDays} days. If you are not satisfied, you can complain to the data-protection authority where you live.</p>

        <h2>Security</h2>
        <p>Passwords are stored only as a hash. In the app, you must log in to see any personal data, and a patient&rsquo;s data can only be seen by that patient and their linked physiotherapist. Our team and service providers only access data when needed to run or fix the service. No system is completely secure; if a breach affects you, we will tell you as the law requires.</p>

        <h2>Children</h2>
        <p>Patients under {P.adultAge} may only use {B.name} under the supervision of a parent or guardian, who creates and manages the account and gives the consents on the child&rsquo;s behalf.</p>

        <h2>Changes</h2>
        <p>We will update this page when what we collect changes, and change the date at the top.</p>
      </>
    ),
  },

  terms: {
    title: 'Terms of use',
    Body: () => (
      <>
        <p>
          These terms apply when you use {B.name}, based in {B.country}. By creating an account you agree to them,
          to the <Link to="/privacy">Privacy policy</Link> and, for physiotherapists and institutions, to
          the <Link to="/pricing">Pricing, cancellation and refund policy</Link>.
        </p>

        <h2>What {B.name} is</h2>
        <p>A tool that lets a physiotherapist assign home exercises and lets the patient do them in front of a camera, with on-screen and spoken feedback on the joint angle and repetitions.</p>

        <h2>Not medical advice, not for emergencies</h2>
        <ul>
          <li>{B.name} does not diagnose or treat any condition and does not replace your physiotherapist or doctor.</li>
          <li>Angles measured by the camera are estimates. They can be wrong because of lighting, camera position, clothing or how much of your body is visible.</li>
          <li>Follow your physiotherapist&rsquo;s instructions. Stop and seek advice if you feel pain or new symptoms, or if anything on your plan says to stop.</li>
          <li>In an emergency, call your local emergency number.</li>
        </ul>

        <h2>Your account</h2>
        <ul>
          <li>Give accurate details and keep your password private. An account is for one person.</li>
          <li>Patients under {P.adultAge} may only use {B.name} under the supervision of a parent or guardian, who is responsible for the account.</li>
        </ul>

        <h2>Physiotherapists and institutions</h2>
        <ul>
          <li>You must be qualified and allowed to practice where you treat patients.</li>
          <li>You are responsible for the exercises, angles, safe ranges and stop criteria you assign, and for confirming each patient is clinically cleared for them.</li>
          <li>Use patients&rsquo; data only to treat them, and follow the health-data and professional rules that apply to you.</li>
          <li>Subscriptions, cancellation and refunds are covered by the <Link to="/pricing">Pricing, cancellation and refund policy</Link>.</li>
          <li><b>Verification:</b> patients can only find and add you once our team has verified your documents. We re-check them every year, with a 30-day grace period. We may suspend an account whose documents are false or expired.</li>
          <li><b>Remote care:</b> {B.name} supports home exercises you prescribe. Make sure any remote follow-up is allowed by the rules that apply to you; World Physiotherapy lists telehealth as not permitted in Lebanon, so take written advice before offering remote treatment.</li>
          <li><b>Financial aid</b> is decided by our team. False documents mean the aid is removed and you cannot apply again for 12 months.</li>
        </ul>

        <h2>Ratings, notes and featured listings</h2>
        <ul>
          <li>Ratings must be honest and about your own care. Do not write insults, threats or discrimination, other people&rsquo;s health details, personal contact details or advertising.</li>
          <li>Physiotherapists must not offer patients anything (discounts, gifts, free sessions) in exchange for a rating, must not rate themselves, and must not pressure a patient to change a rating.</li>
          <li>Our review team may hide a note, remove a rating that is abusive or fake, and remove a profile photo that is not a clear, professional photo of the physiotherapist.</li>
          <li>&ldquo;Featured&rdquo; is a paid placement, or one granted by our team. Featured physiotherapists appear first in their region, in random order, and are always labelled &ldquo;Featured&rdquo;. It is not a recommendation by {B.name}, and it does not change ratings or verification.</li>
        </ul>

        <h2>Price</h2>
        <p>{B.name} is free for patients. Physiotherapists pay a monthly plan, by Whish Money transfer, which we confirm. Plans, discounts, aid and refunds are explained in the <Link to="/pricing">Pricing, cancellation and refund policy</Link>.</p>

        <h2>Acceptable use</h2>
        <p>Do not misuse the service: no access to other people&rsquo;s accounts or data, no attempts to break or overload it, and nothing unlawful.</p>

        <h2>Availability and changes</h2>
        <p>We work to keep {B.name} running, but cannot promise it will always be available or free of errors. We may change or stop features, and will update these terms when we do.</p>

        <h2>Liability</h2>
        <p>We are not responsible for losses caused by using exercises or measurements against your physiotherapist&rsquo;s advice, or by events outside our control. Nothing in these terms limits liability that cannot be limited by law, or your rights as a consumer.</p>

        <h2>Ending your use</h2>
        <p>You can stop using {B.name} at any time and ask us to delete your account ({mailto(B.privacyEmail)}). We may suspend an account that breaks these terms.</p>

        <h2>Law and contact</h2>
        <p>These terms are governed by the laws of {B.country}, and disputes are handled by the competent courts of {B.country}, without affecting any rights you have under the laws of the country where you live. Questions: {mailto(B.email)}.</p>
      </>
    ),
  },

  pricing: {
    title: 'Pricing, cancellation and refunds',
    Body: () => (
      <>
        <p>{B.name} is <b>free for patients</b>. Each physiotherapist pays a monthly plan based on how many active patients they have. You pay by Whish Money transfer and enter the receipt reference in the app; we confirm it within 1 working day.</p>

        <h2>Prices</h2>
        <table className="data-table">
          <thead><tr><th>Patients linked at the same time</th><th>Price per physiotherapist</th></tr></thead>
          <tbody>
            {PLANS.map((plan, i) => (
              <tr key={plan.price}><td>{planLabel(plan, i)}</td><td>${plan.price} per month</td></tr>
            ))}
          </tbody>
        </table>
        <p>Prices are in US dollars. Each party pays its own bank or transfer fees. If a tax applies, it is shown on the invoice. An institution pays the same price for each of its physiotherapists unless we agree otherwise in writing.</p>

        <h2>Financial aid</h2>
        <ul>
          <li>Five tracks can lower the price: early career (graduated in the last 24 months, given once), income hardship (based on your net practice income), war or displacement (your clinic, home or practice was affected), a community care pledge (free or reduced sessions for referred low-income patients) and sponsored seats (paid by an NGO, the Ministry of Public Health, the OPTL or a university).</li>
          <li>When you apply, you confirm where your clinic is. Your region&rsquo;s typical prices and needs count in our decision, even without another track, and your workplace proof confirms the region.</li>
          <li>Discounts are capped, and the price never goes below $6 a month, unless a sponsor pays for your seat.</li>
          <li>We decide within 5 working days, based on your documents. Larger discounts are checked by two reviewers. Aid lasts 6 months and is renewed with fresh proof.</li>
        </ul>

        <h2>Paying a year ahead, pilot and referrals</h2>
        <ul>
          <li>Pay 12 months ahead for the price of 10.</li>
          <li>Pilot physiotherapists also pay half price for 12 months after the free first month.</li>
          <li>Refer another physiotherapist with your public ID: you both get one free month once they are verified.</li>
        </ul>

        <h2>Featured listing</h2>
        <ul>
          <li>A verified physiotherapist with a complete public profile can be featured at the top of the Physiotherapists page in their own practice region for {P.featureDays} days.</li>
          <li>The price starts from the price of 1 day shown in the app before you pay, and is lower per day for longer periods (3, 7, 14 and 30 days). Financial aid does not apply.</li>
          <li>You pay by Whish Money transfer. Featuring starts when we confirm the payment, or on the first date a place is free: only a few physiotherapists (currently {P.featureSlots}) are featured per region at the same time. The app shows that date before you pay.</li>
          <li><b>Refunds:</b> a featured listing is not refunded once it has started. Before it starts you can ask for a full refund. If we cannot find your payment, the listing does not start and we tell you. If we cancel a running listing without you breaking the <Link to="/terms">Terms</Link>, we refund the days not used.</li>
        </ul>

        <h2>Billing</h2>
        <ul>
          <li><b>Before you pay:</b> opening an account and using the demo are free. Your documents must be approved within {P.verifyDays} days of sign-up; the time we need to check them does not count. After that the demo closes, your account is kept, and you can still send your documents. Once approved, you have {P.exploreDays} days to look around and create exercises. After that you pay to continue. You can invite patients once you have paid.</li>
          <li><b>Pilot:</b> only physiotherapists accepted into the pilot get {P.trialDays} free days, counted from the day their documents are approved.</li>
          <li>You are billed monthly, in advance, from the day your subscription starts.</li>
          <li>Changing plan takes effect straight away. You can move to a smaller plan only if your current patients fit within it. The new price applies from your next payment; the month you have already paid for is not charged again or refunded.</li>
          <li>You cannot link more patients than your plan allows; choose a bigger plan first in Plan and billing.</li>
        </ul>

        <h2>Cancelling</h2>
        <ul>
          <li>You can cancel at any time by emailing {mailto(B.email)}. There is no minimum period and no cancellation fee.</li>
          <li>Cancellation takes effect at the end of the month you have already paid for. You keep full access until then and are not charged again.</li>
          <li>After that, we may limit your account so you cannot link new patients or assign exercises until you subscribe again. Your patients keep their free accounts and their own results.</li>
        </ul>

        <h2>Refunds</h2>
        <ul>
          <li><b>First payment guarantee:</b> if you are new to {B.name}, you can get a full refund of your first payment by asking within {P.moneyBackDays} days of paying it.</li>
          <li><b>Always refunded:</b> duplicate payments, billing mistakes, and any charge made after your cancellation took effect.</li>
          <li><b>Long outages:</b> if {B.name} is unavailable for more than {P.outageHours} hours in a row because of a problem on our side, we refund or credit those days, pro rata, if you ask.</li>
          <li><b>If we end the service</b> or close your account without you breaking the <Link to="/terms">Terms</Link>, we refund the unused part of the month you paid for.</li>
          <li>Otherwise, months that have already started are not refunded, including when you cancel part-way through a month.</li>
          <li>Accounts closed because they broke the Terms are not refunded for the current month.</li>
        </ul>

        <h2>How to ask for a refund</h2>
        <p>Email {mailto(B.email)} within {P.refundRequestDays} days of the payment, with your name and the payment date. We reply within {P.refundReplyDays} business days, and pay approved refunds within {P.refundPayDays} days, using the same method you paid with where possible.</p>

        <h2>Late payment</h2>
        <p>If your paid period, or your free first month, ends and you have not paid within {P.latePaymentDays} days, your account is paused until you pay: you can still log in, see your patients and remove them, and your patients keep doing their current exercises, but you cannot link new patients or change exercise plans. While it is paused, new patients cannot link to you. We never delete patients&rsquo; data because of a late payment.</p>

        <h2>Price changes</h2>
        <p>We will email you at least {P.priceNoticeDays} days before a price change. The new price applies from your first billing month after the notice, and you can cancel before then.</p>

        <h2>Your legal rights</h2>
        <p>Nothing in this policy limits any right you have under the consumer-protection laws that apply to you.</p>
      </>
    ),
  },

  cookies: {
    title: 'Cookies and storage',
    Body: () => (
      <>
        <p>{B.name} sets <b>no cookies</b> and uses no analytics, advertising or third-party trackers. It saves a few items in your browser&rsquo;s storage, only so the features you use work:</p>
        <table className="data-table">
          <thead><tr><th>Item</th><th>What it is for</th><th>When it is removed</th></tr></thead>
          <tbody>
            <tr><td><code>authToken</code></td><td>Keeps you logged in</td><td>When you log out, or when the login expires</td></tr>
            <tr><td><code>pendingSessions</code></td><td>Exercise results saved while you were offline, so they can be sent later</td><td>As soon as they are sent</td></tr>
            <tr><td><code>appLanguage</code></td><td>The language you chose for the app</td><td>When you clear your browser data</td></tr>
            <tr><td><code>routineDraft</code></td><td>Repetitions counted so far, so that closing the page by accident does not lose them</td><td>When the exercise is saved</td></tr>
            <tr><td><code>draft</code> <code>programDraft</code></td><td>A message or program you have not sent yet</td><td>When you send it, log out or close the tab</td></tr>
            <tr><td><code>supportChat</code> <code>welcomedBack</code> <code>pendingInvite</code></td><td>Your chat with the assistant, a greeting you closed, and the invite you opened</td><td>When you close the tab</td></tr>
            <tr><td><code>demoState</code> <code>demoTipsSeen</code> <code>demoTipsOff</code></td><td>The sample data and tips of the physiotherapist demo</td><td>When you clear your browser data</td></tr>
            <tr><td><code>coachLanguage</code></td><td>The coach language you chose</td><td>When you clear your browser data</td></tr>
            <tr><td><code>storageNoticeSeen</code></td><td>Remembers that you closed the storage notice</td><td>When you clear your browser data</td></tr>
            <tr><td><code>physiosRegion</code></td><td>The region you chose on the Physiotherapists page</td><td>When you clear your browser data</td></tr>
          </tbody>
        </table>
        <p>If your physiotherapist adds a YouTube video to an exercise, it is loaded from youtube-nocookie.com. Once you play it, YouTube may store its own items in your browser under Google&rsquo;s privacy policy; {B.name} cannot read or control them. See the <Link to="/privacy">Privacy policy</Link>.</p>
        <p>Vimeo videos are loaded from player.vimeo.com with tracking turned off. Once you play one, Vimeo may store items needed to play it under its own privacy policy; {B.name} cannot read or control them.</p>
        <p>These items are strictly necessary for the service you asked for, so we do not ask for consent to use them. If we ever add optional cookies or analytics, we will ask for your consent first and you will be able to refuse.</p>
        <p>You can delete these items at any time in your browser settings (for this site: clear site data). You will then be logged out, and any results not yet sent will be lost.</p>
      </>
    ),
  },

  accessibility: {
    title: 'Accessibility',
    Body: () => (
      <>
        <p>We want everyone, including people in pain, older people and people with disabilities, to be able to use {B.name}. We aim to meet the Web Content Accessibility Guidelines (WCAG) 2.2 at level AA.</p>
        <h2>What we have done</h2>
        <ul>
          <li>Large default text (18px), high-contrast colours, and buttons at least 44 pixels tall.</li>
          <li>Everything can be used with a keyboard, with a clearly visible focus outline.</li>
          <li>Form fields have visible labels, and errors are explained in words, not only in colour.</li>
          <li>The exercise coach speaks its feedback, so you don&rsquo;t need to look at the screen.</li>
          <li>Animations are reduced if your device is set to reduce motion.</li>
          <li>The app, the exercise coach and these policies are available in eight languages: Arabic (right-to-left), Western Armenian, English, French, Spanish, German, Italian and Turkish.</li>
        </ul>
        <h2>Known limitations</h2>
        <ul>
          <li>The exercise coach needs a camera and enough of your body in view to measure angles.</li>
          <li>A few rare technical messages from the server, which only appear if something goes wrong inside the app, are in English only.</li>
          <li>The site has not yet been audited by an independent accessibility expert.</li>
        </ul>
        <h2>Tell us about a problem</h2>
        <p>If something is hard to use, email {mailto(B.email)} and say which page and what happened. We will reply and work on a fix.</p>
      </>
    ),
  },
}
