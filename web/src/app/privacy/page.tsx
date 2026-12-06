import type { Metadata } from "next";
import { Contact, LEGAL, LegalPage, Section } from "@/components/LegalPage";

export const metadata: Metadata = { title: "Privacy Policy", description: "What RAYFOLIO collects, why, who it is shared with, and your rights." };

export default function Privacy() {
  return (
    <LegalPage
      title="Privacy Policy"
      intro={
        <>
          RAYFOLIO is a money-planning app for the web and Android, run by {LEGAL.operator} (&quot;we&quot;). This policy explains what we collect, why, who helps us run the service, and the choices you have. It is written to meet the Nigeria Data Protection Act 2023 (NDPA). Write to <Contact /> with any question.
        </>
      }
    >
      <Section n={1} title="What we collect">
        <ul>
          <li>
            <strong>Account details:</strong> your first and last name, email address, password (stored only as a secure hash by our authentication provider) and, if you give it, your phone number. If you sign in with Google, we receive your name and email from Google.
          </li>
          <li>
            <strong>Your money plan:</strong> the accounts, wallets, sub-wallets, planned amounts, balances, goals and transactions you enter, plus the occupation, budget and notes you give the AI planner. This is stored so it can be backed up and synced between your devices.
          </li>
          <li>
            <strong>Subscription and payment records:</strong> your plan, its status and renewal date, and payment references from Paystack. We never see or store your card number.
          </li>
          <li>
            <strong>Usage counts:</strong> how many AI plans and coach messages you use each day, to apply your plan&apos;s daily limit.
          </li>
          <li>
            <strong>Technical data:</strong> standard server logs (such as IP address, device and browser type, and times of requests) kept by our hosting providers for security and troubleshooting.
          </li>
        </ul>
      </Section>

      <Section n={2} title="Bank alerts on Android stay on your phone">
        <p>
          If you turn on transaction detection in the Android app, RAYFOLIO reads notifications from banking and fintech apps on your phone to suggest transactions. You choose whether to grant notification access, and you can withdraw it at any time in Android settings.
        </p>
        <p>
          <strong>These alerts are processed only on your device.</strong> They are not uploaded to our servers, not synced, and not sent to the AI. Only a transaction you choose to add becomes part of your money plan.
        </p>
      </Section>

      <Section n={3} title="Why we use it (and our legal basis)">
        <ul>
          <li>
            <strong>To provide the service you signed up for</strong> (contract): creating your account, syncing your plan, generating AI plans and coach replies, and running your subscription.
          </li>
          <li>
            <strong>To keep RAYFOLIO secure and working</strong> (legitimate interests): preventing abuse, enforcing daily limits, fixing errors.
          </li>
          <li>
            <strong>To meet legal obligations</strong>: keeping payment records as required by law.
          </li>
          <li>
            <strong>With your consent</strong>: Android notification access, and any optional feature that asks first. You can withdraw consent at any time.
          </li>
        </ul>
        <p>We do not sell your personal data, and we do not use it for advertising.</p>
      </Section>

      <Section n={4} title="The AI features">
        <p>
          The AI planner and coach send the minimum needed to answer you to an AI provider (currently Groq, or xAI if we switch): your budget, occupation, the facts and notes you give the planner, your account names and wallet names, and for the coach a summary of the account you are viewing (wallet amounts, goals, spending by category, score) together with your first name and your messages. Your email, phone number and bank alerts are not sent.
        </p>
        <p>
          AI answers can be wrong. The coach can suggest changes such as creating a wallet or moving money, but nothing changes until you tap Apply. RAYFOLIO does not give investment, tax, loan or legal advice.
        </p>
      </Section>

      <Section n={5} title="Who helps us run RAYFOLIO">
        <p>We share data only with service providers that process it for us, under their own security and data-protection terms:</p>
        <ul>
          <li><strong>Supabase:</strong> sign-in, database and server functions (stores your account, plan and subscription data).</li>
          <li><strong>Vercel:</strong> hosts the website.</li>
          <li><strong>Groq / xAI:</strong> generate AI plans and coach replies (see section 4).</li>
          <li><strong>Paystack:</strong> processes payments and subscriptions. Paystack handles your card details under its own privacy policy.</li>
          <li><strong>Google:</strong> only if you choose &quot;Continue with Google&quot;.</li>
          <li><strong>An exchange-rate service:</strong> we fetch public currency rates; no personal data is sent.</li>
        </ul>
        <p>We may also disclose data if the law requires it, or to protect the rights and safety of our users and the service.</p>
      </Section>

      <Section n={6} title="International transfers">
        <p>
          Some of these providers store or process data outside Nigeria. Where that happens we rely on the safeguards the NDPA allows, such as the provider&apos;s contractual data-protection commitments, and we only share what each provider needs.
        </p>
      </Section>

      <Section n={7} title="How long we keep it">
        <ul>
          <li>Your account and money plan: for as long as you keep your account.</li>
          <li>When you delete your account: your profile, plan, subscription record, payment records and AI usage counts are deleted from our database straight away. Copies in our providers&apos; backups and logs expire on their normal schedules.</li>
          <li>Paystack keeps its own records of payments as the law requires.</li>
        </ul>
      </Section>

      <Section n={8} title="Your rights and choices">
        <p>Under the NDPA you can ask to access, correct, delete or receive a copy of your personal data, object to or restrict how we use it, and withdraw consent. In the app you can already:</p>
        <ul>
          <li>edit your name and phone number, and your whole money plan;</li>
          <li>delete your account and all its data in Settings → Account → Delete account;</li>
          <li>turn transaction detection on or off.</li>
        </ul>
        <p>
          For anything else, write to <Contact />. We aim to reply within 30 days. If you are not satisfied, you can complain to the Nigeria Data Protection Commission (NDPC).
        </p>
      </Section>

      <Section n={9} title="Security">
        <p>
          Data travels over encrypted connections. Each user can only read their own data: the database enforces this, not just the app. Payment and usage records can only be touched by our server. No system is perfectly secure, so please use a strong password, and tell us at once if you think your account has been misused.
        </p>
      </Section>

      <Section n={10} title="Data kept on your device">
        <p>
          The app keeps a copy of your plan and your sign-in session in your browser or phone storage so it works offline. Signing out removes it from that device. We do not use advertising or tracking cookies.
        </p>
      </Section>

      <Section n={11} title="Children">
        <p>RAYFOLIO is meant for people aged 18 and over. We do not knowingly collect data from children; if you believe a child has signed up, contact us and we will delete the account.</p>
      </Section>

      <Section n={12} title="Changes">
        <p>We may update this policy. We will change the date at the top and, for significant changes, tell you in the app or by email before they take effect.</p>
      </Section>
    </LegalPage>
  );
}
