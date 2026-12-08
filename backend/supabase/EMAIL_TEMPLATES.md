# Digital Home — Branded Supabase Auth Email Templates

Paste these templates into **Supabase Dashboard → Authentication → Email Templates**, and configure your redirect URLs under **Authentication → URL Configuration**:

- **Site URL (Local Dev):** `http://localhost:3000`
- **Site URL (Production):** `https://your-production-domain.com`
- **Additional Redirect URLs:**
  - `http://localhost:3000/auth/callback`
  - `https://your-production-domain.com/auth/callback`

> **Dynamic Variables Used:**
> - `{{ .Data.full_name }}` — populated automatically from `user_metadata.full_name` on signup.
> - `{{ .Email }}` — the customer's registered email address.
> - `{{ .ConfirmationURL }}` — the secure Supabase verification / recovery link pointing back to `/auth/callback`.

---

## 1. Confirm Signup (`Confirm signup`)

**Subject:** `Confirm your Digital Home account, {{ .Data.full_name }}`

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Confirm Your Digital Home Account</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f6ff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f4f6ff;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#ffffff;border-radius:20px;border:1px solid #e2e8f0;overflow:hidden;box-shadow:0 14px 36px rgba(15,23,42,0.08);">
          <!-- Gradient Top Bar -->
          <tr>
            <td style="height:6px;background:linear-gradient(90deg,#4f46e5,#7c3aed,#ec4899);"></td>
          </tr>
          <!-- Header -->
          <tr>
            <td style="padding:32px 32px 16px 32px;">
              <p style="margin:0;font-size:12px;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;color:#4f46e5;">
                Digital Home Bangladesh
              </p>
              <h1 style="margin:8px 0 0 0;font-size:24px;font-weight:800;line-height:1.25;color:#0f172a;">
                Welcome, {{ if .Data.full_name }}{{ .Data.full_name }}{{ else }}there{{ end }}!
              </h1>
            </td>
          </tr>
          <!-- Body -->
          <tr>
            <td style="padding:8px 32px 24px 32px;font-size:15px;line-height:1.6;color:#334155;">
              <p style="margin:0 0 16px 0;">
                Thanks for creating your <strong>Digital Home</strong> account with <strong>{{ .Email }}</strong>.
                Confirm your email address below to unlock instant checkout, order tracking, and official BDT invoices.
              </p>
              <table role="presentation" cellspacing="0" cellpadding="0" style="margin:24px 0;">
                <tr>
                  <td align="center" style="border-radius:999px;background:linear-gradient(90deg,#4f46e5,#7c3aed);">
                    <a href="{{ .ConfirmationURL }}" target="_blank" rel="noopener noreferrer"
                       style="display:inline-block;padding:14px 28px;font-size:14px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:999px;">
                      Confirm Email &amp; Activate Account
                    </a>
                  </td>
                </tr>
              </table>
              <p style="margin:0 0 8px 0;font-size:13px;color:#64748b;">
                If the button doesn&rsquo;t work, copy and paste this link into your browser:
              </p>
              <p style="margin:0;font-size:12px;word-break:break-all;color:#4f46e5;">
                {{ .ConfirmationURL }}
              </p>
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="padding:20px 32px;background-color:#f8fafc;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;">
              <p style="margin:0;">
                If you didn&rsquo;t create a Digital Home account, you can safely ignore this email.
              </p>
              <p style="margin:6px 0 0 0;font-weight:700;color:#0f172a;">
                Digital Home · Instant Digital Subscriptions in Bangladesh
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
```

---

## 2. Reset Password (`Reset password`)

**Subject:** `Reset your Digital Home password`

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Reset Your Digital Home Password</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f6ff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f4f6ff;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#ffffff;border-radius:20px;border:1px solid #e2e8f0;overflow:hidden;box-shadow:0 14px 36px rgba(15,23,42,0.08);">
          <!-- Gradient Top Bar -->
          <tr>
            <td style="height:6px;background:linear-gradient(90deg,#4f46e5,#7c3aed,#ec4899);"></td>
          </tr>
          <!-- Header -->
          <tr>
            <td style="padding:32px 32px 16px 32px;">
              <p style="margin:0;font-size:12px;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;color:#4f46e5;">
                Digital Home Security
              </p>
              <h1 style="margin:8px 0 0 0;font-size:24px;font-weight:800;line-height:1.25;color:#0f172a;">
                Reset Your Password
              </h1>
            </td>
          </tr>
          <!-- Body -->
          <tr>
            <td style="padding:8px 32px 24px 32px;font-size:15px;line-height:1.6;color:#334155;">
              <p style="margin:0 0 16px 0;">
                Hi {{ if .Data.full_name }}{{ .Data.full_name }}{{ else }}there{{ end }},
                we received a request to reset the password for your Digital Home account (<strong>{{ .Email }}</strong>).
              </p>
              <table role="presentation" cellspacing="0" cellpadding="0" style="margin:24px 0;">
                <tr>
                  <td align="center" style="border-radius:999px;background:linear-gradient(90deg,#4f46e5,#7c3aed);">
                    <a href="{{ .ConfirmationURL }}" target="_blank" rel="noopener noreferrer"
                       style="display:inline-block;padding:14px 28px;font-size:14px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:999px;">
                      Choose a New Password
                    </a>
                  </td>
                </tr>
              </table>
              <p style="margin:0 0 8px 0;font-size:13px;color:#64748b;">
                If the button doesn&rsquo;t work, copy and paste this link into your browser:
              </p>
              <p style="margin:0;font-size:12px;word-break:break-all;color:#4f46e5;">
                {{ .ConfirmationURL }}
              </p>
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="padding:20px 32px;background-color:#f8fafc;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;">
              <p style="margin:0;">
                If you didn&rsquo;t request a password reset, you can safely ignore this email—your password will remain unchanged.
              </p>
              <p style="margin:6px 0 0 0;font-weight:700;color:#0f172a;">
                Digital Home · Instant Digital Subscriptions in Bangladesh
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
```
