package com.rayfolio.app.detect;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

/** The native gate must keep real alerts and drop everything else (privacy). */
public class BankNotificationFilterTest {

    @Test
    public void keepsBankSmsAndFintechAlerts() {
        assertTrue(BankNotificationService.looksLikeTransaction("Acct: 012****345 Amt: NGN5,000.00 DR Desc: POS PURCHASE"));
        assertTrue(BankNotificationService.looksLikeTransaction("Acct:22XXXX12 CR Amt:250,000.00 Desc:SALARY"));
        assertTrue(BankNotificationService.looksLikeTransaction("Transfer Successful. You have sent ₦2,500.00 to JOHN DOE"));
        assertTrue(BankNotificationService.looksLikeTransaction("Credit Alert · You just received N20,000 from Ada"));
    }

    @Test
    public void dropsOrdinaryNotifications() {
        assertFalse(BankNotificationService.looksLikeTransaction("Mum: are you coming home on Sunday?"));
        assertFalse(BankNotificationService.looksLikeTransaction("Your parcel has been delivered"));
        assertFalse(BankNotificationService.looksLikeTransaction("Meeting moved to 3pm"));
        assertFalse(BankNotificationService.looksLikeTransaction("Price: ₦4,000 per bag")); // amount, but no transaction word
        assertFalse(BankNotificationService.looksLikeTransaction("I sent the file"));       // transaction word, no amount
        assertFalse(BankNotificationService.looksLikeTransaction(null));
    }

    @Test
    public void neverReadsChatApps() {
        assertTrue(BankNotificationService.isExcluded("com.whatsapp"));
        assertTrue(BankNotificationService.isExcluded("org.telegram.messenger"));
        assertTrue(BankNotificationService.isExcluded("com.google.android.gm"));
        assertFalse(BankNotificationService.isExcluded("com.google.android.apps.messaging"));
    }
}
