
import { Resend } from 'resend';

if (!process.env.RESEND_API_KEY) {
    throw new Error('RESEND_API_KEY is missing from the environment.');
}

if (!process.env.EMAIL_FROM) {
    throw new Error('EMAIL_FROM is missing from the environment.');
}

const resend = new Resend(process.env.RESEND_API_KEY);

export async function sendEmail({ to, subject, html, text }) {
    try {
        const { data, error } = await resend.emails.send({
            from: process.env.EMAIL_FROM,
            to,
            subject,
            html,
            text,
        });

        if (error) {
            console.error('[email-error]', error);
            throw new Error(error.message || 'Resend email delivery failed.');
        }

        console.log('[email-result]', {
            id: data?.id,
            to,
            status: 'accepted',
        });

        return data;
    } catch (error) {
        console.error('[email-error]', {
            message: error.message,
        });

        throw new Error('Unable to send email. Please try again.');
    }
}
