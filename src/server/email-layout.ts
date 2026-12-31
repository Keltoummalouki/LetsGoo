export type Message = {
  subject: string;
  preview: string;
  title: string;
  text: string;
  action: string;
  link: string;
  // Why someone who did not ask for it can ignore it.
  ignore: string;
};
const escape = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const font = "font-family: Figtree, 'Helvetica Neue', Helvetica, Arial, sans-serif;";
const table = 'role="presentation" cellpadding="0" cellspacing="0" border="0"';

export const plainEmail = ({ title, text, link, ignore }: Message) =>
  `${title}\n\n${text}\n\n${link}\n\n${ignore}`;

// Email programs only understand tables and inline styles.
export function htmlEmail(message: Message, site: string) {
  const { subject, preview, title, text, action, link, ignore } = Object.fromEntries(
    Object.entries(message).map(([key, value]) => [key, escape(value)]),
  ) as Message;
  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="color-scheme" content="light only" />
    <title>${subject}</title>
    <style>
      @media screen {
        @font-face { font-family: "Figtree"; src: url("${escape(site)}/fonts/figtree-variable.ttf") format("truetype"); font-weight: 300 900; }
        @font-face { font-family: "Figtree"; src: url("${escape(site)}/fonts/figtree-italic-variable.ttf") format("truetype"); font-weight: 300 900; font-style: italic; }
      }
    </style>
  </head>
  <body style="margin: 0; padding: 0; background-color: #ffffff;">
    <div style="display: none; max-height: 0; overflow: hidden; opacity: 0;">${preview}</div>
    <table ${table} width="100%" bgcolor="#ffffff">
      <tr>
        <td align="center" style="padding: 0 18px; border-bottom: 1px solid #e6e7ed;">
          <table ${table} width="100%" style="max-width: 560px;">
            <tr>
              <td style="padding: 22px 0; ${font} font-size: 28px; line-height: 1; font-weight: 900; font-style: italic; letter-spacing: -1.4px;">
                <a href="${escape(site)}" style="color: #0e1016; text-decoration: none;">Lets<span style="color: #ff5412;">Goo</span></a>
              </td>
            </tr>
          </table>
        </td>
      </tr>
      <tr>
        <td align="center" style="padding: 32px 18px 0;">
          <table ${table} width="100%" bgcolor="#ffffff" style="max-width: 560px; border: 1px solid #e6e7ed; border-radius: 24px; border-collapse: separate;">
            <tr>
              <td style="padding: 32px 28px; ${font}">
                <h1 style="margin: 0 0 12px; font-size: 34px; line-height: 1.12; font-weight: 800; letter-spacing: -1.2px; color: #0e1016;">${title}</h1>
                <p style="margin: 0 0 26px; font-size: 16px; line-height: 1.5; color: #565b68;">${text}</p>
                <table ${table}>
                  <tr>
                    <td align="center" bgcolor="#0e1016" style="border-radius: 999px;">
                      <a href="${link}" style="display: inline-block; padding: 14px 26px; ${font} font-size: 16px; line-height: 20px; font-weight: 700; color: #ffffff; text-decoration: none; border-radius: 999px;">${action}</a>
                    </td>
                  </tr>
                </table>
                <p style="margin: 26px 0 0; font-size: 14px; line-height: 1.5; color: #565b68;">
                  Button not working? Use <a href="${link}" style="color: #cc3d00; text-decoration: underline;">this link</a>.
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
      <tr>
        <td align="center" style="padding: 28px 18px 40px;">
          <table ${table} width="100%" style="max-width: 560px;">
            <tr>
              <td style="${font} font-size: 13px; line-height: 1.5; color: #565b68;">${ignore}</td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}
