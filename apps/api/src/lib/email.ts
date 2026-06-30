import nodemailer from 'nodemailer'

function getTransporter() {
  const host = process.env.SMTP_HOST
  if (!host || host === 'localhost') return null
  return nodemailer.createTransport({
    host,
    port: Number(process.env.SMTP_PORT) || 587,
    secure: Number(process.env.SMTP_PORT) === 465,
    auth: {
      user: process.env.SMTP_USER || '',
      pass: process.env.SMTP_PASS || '',
    },
  })
}

export async function sendInvitationEmail(params: {
  to: string
  siteName: string
  invitedByName: string
  token: string
}) {
  const transporter = getTransporter()
  if (!transporter) {
    console.log(`[EMAIL SIMULATED] To: ${params.to}, Subject: Invitation à rejoindre ${params.siteName}`)
    console.log(`[EMAIL SIMULATED] Lien: ${process.env.API_URL || 'http://localhost:4000'}/api/invitations/${params.token}/accept`)
    return
  }

  const appUrl = process.env.AUTH_URL || 'http://localhost:3000'
  const acceptUrl = `${appUrl}/invitations/${params.token}`

  await transporter.sendMail({
    from: process.env.SMTP_FROM || 'noreply@mylocation.fr',
    to: params.to,
    subject: `Invitation à rejoindre ${params.siteName} sur MyLocation`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2>Invitation à rejoindre un site</h2>
        <p>Bonjour,</p>
        <p><strong>${params.invitedByName}</strong> vous invite à collaborer sur le site <strong>${params.siteName}</strong>.</p>
        <p>Cliquez sur le lien ci-dessous pour accepter l'invitation :</p>
        <p style="text-align: center;">
          <a href="${acceptUrl}"
             style="display: inline-block; padding: 12px 24px; background-color: #1F5F6B; color: white; text-decoration: none; border-radius: 6px;">
            Accepter l'invitation
          </a>
        </p>
        <p>Si vous n'avez pas de compte, vous serez invité à en créer un.</p>
        <p>Ce lien expire dans 7 jours.</p>
        <hr style="border: none; border-top: 1px solid #eee;" />
        <p style="color: #888; font-size: 12px;">MyLocation — Application de gestion locative</p>
      </div>
    `,
  })
}
