import type { Metadata } from "next";
import Link from "next/link";
import { Contact, LEGAL, LegalPage, Section } from "@/components/LegalPage";

export const metadata: Metadata = { title: "Terms of Service", description: "The terms for using RAYFOLIO." };

export default function Terms() {
  return (
    <LegalPage
      title="Terms of Service"
      intro={
        <>
          These terms are an agreement between you and {LEGAL.operator} (&quot;we&quot;) for using RAYFOLIO on the web and on Android. By creating an account you agree to them and to our{" "}
          <Link href="/privacy" className="font-semibold text-fg underline underline-offset-2">Privacy Policy</Link>. Please read them; questions go to <Contact />.
        </>
      }
    >
      <Section n={1} title="What RAYFOLIO is, and is not">
        <p>
          RAYFOLIO is a planning tool. It helps you give your money a job by dividing a budget into wallets, tracking what you record, and coaching better habits. <strong>RAYFOLIO is not a bank, wallet provider or financial adviser.</strong> It does not hold, send or receive your money: the balances in the app are records you keep, not funds. Moving money between wallets in the app does not move real money.
        </p>
      </Section>

      <Section n={2} title="Your account">
        <ul>
          <li>You must be at least 18 and able to enter a binding agreement.</li>
          <li>Give accurate details and keep your password (or Google account) secure. You are responsible for activity on your account.</li>
          <li>One person per account. Tell us at once if you think someone else has used it.</li>
        </ul>
      </Section>

      <Section n={3} title="AI features">
        <p>
          The AI planner and coach produce suggestions automatically and can be wrong or unsuitable for your situation. They are general budgeting guidance, <strong>not investment, tax, loan or legal advice</strong>. You decide what to do: suggested changes only happen when you tap Apply, and you can edit or undo your plan at any time. AI features have daily limits that depend on your plan, and may be unavailable at times, in which case the app uses its built-in planner.
        </p>
      </Section>

      <Section n={4} title="Transaction detection on Android">
        <p>
          If you allow notification access, the app reads bank and fintech alerts on your phone to suggest transactions. Detection can miss or misread alerts; check suggestions before adding them. You can turn it off at any time.
        </p>
      </Section>

      <Section n={5} title="Plans and payments">
        <ul>
          <li>Junior is free. Senior (₦3,000), Manager (₦5,000) and Partner (₦10,000) are monthly subscriptions, billed through Paystack. Prices may change; we will tell you before a change affects your next payment.</li>
          <li>Subscriptions renew automatically each month until you cancel. Cancel any time in Settings; you keep your paid plan until the end of the period you paid for.</li>
          <li>If a renewal fails, you keep your paid plan for a short grace period while you update your card, then move to Junior. Your data is kept.</li>
          <li>Payments are not refundable except where the law requires, or where we charged you in error.</li>
        </ul>
      </Section>

      <Section n={6} title="Acceptable use">
        <p>Do not misuse RAYFOLIO. In particular, do not:</p>
        <ul>
          <li>break the law or use the service for fraud or to launder money;</li>
          <li>try to access other people&apos;s data, or probe, overload or disrupt our systems;</li>
          <li>get around plan limits, or resell or copy the service;</li>
          <li>use the AI features to produce harmful or unlawful content.</li>
        </ul>
        <p>We may suspend or close accounts that break these terms, with notice where we reasonably can.</p>
      </Section>

      <Section n={7} title="Your data">
        <p>
          Your money plan is yours. You give us permission to store and process it only to run RAYFOLIO for you, as described in the Privacy Policy. You can delete your account and its data at any time in Settings.
        </p>
      </Section>

      <Section n={8} title="Our service">
        <p>
          RAYFOLIO, its design, brand and software belong to us. We work to keep it available and your data safe, but the service is provided &quot;as is&quot;: we cannot promise it will always be uninterrupted or error-free, and features may change. Keep your own records of anything important.
        </p>
      </Section>

      <Section n={9} title="Liability">
        <p>
          To the extent the law allows, we are not liable for indirect or consequential losses, or for financial decisions you make based on the app or its AI suggestions. Our total liability to you for any claim is limited to the amount you paid us in the 3 months before the claim. Nothing in these terms limits liability that cannot legally be limited, or your rights as a consumer under Nigerian law.
        </p>
      </Section>

      <Section n={10} title="Ending the agreement">
        <p>You can stop using RAYFOLIO and delete your account at any time. If we close the service, we will give you reasonable notice.</p>
      </Section>

      <Section n={11} title="Changes and law">
        <p>
          We may update these terms; we will change the date at the top and tell you in advance of significant changes. Continuing to use RAYFOLIO after a change means you accept it. These terms are governed by the laws of the Federal Republic of Nigeria, and disputes go to the Nigerian courts.
        </p>
      </Section>
    </LegalPage>
  );
}
