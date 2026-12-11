
const BREVO_API_URL = 'https://api.brevo.com/v3/smtp/email';

const apiKey = process.env.BREVO_API_KEY;
const senderEmail = process.env.EMAIL_FROM;
const senderName = process.env.BREVO_SENDER_NAME || 'Our Stories';

if (!apiKey) {
    throw new Error('BREVO_API_KEY is missing from the environment.');
}

if (!senderEmail) {
    throw new Error('EMAIL_FROM is missing from the environment.');
}

export async function sendEmail({ to, subject, html, text }) {
    try {
        const response = await fetch(BREVO_API_URL, {
            method: 'POST',
            headers: {
                accept: 'application/json',
                'api-key': apiKey,
                'content-type': 'application/json',
            },
            body: JSON.stringify({
                sender: {
                    name: senderName,
                    email: senderEmail,
                },
                to: [{ email: to }],
                subject,
                ...(html ? { htmlContent: html } : {}),
                ...(text ? { textContent: text } : {}),
            }),
        });

        const result = await response.json().catch(() => ({}));

        if (!response.ok) {
            console.error('[email-error]', {
                status: response.status,
                message: result.message || result.code || 'Brevo request failed',
            });

            throw new Error('Brevo email delivery failed.');
        }

        console.log('[email-result]', {
            messageId: result.messageId,
            recipient: to,
            status: 'accepted',
        });

        return result;
    } catch (error) {
        console.error('[email-error]', {
            message: error.message,
        });

        throw new Error('Unable to send email. Please try again.');
    }
}
