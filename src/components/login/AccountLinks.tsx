"use client";

import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Divider from "@mui/material/Divider";
import Link from "@mui/material/Link";
import { useT } from "@/i18n/client";

/** To ChurchTools: forgotten password, new account. */
export default function AccountLinks({ churchToolsUrl }: { churchToolsUrl: string }) {
  const { login: { form: t } } = useT();

  return (
    <>
      <Box sx={{ textAlign: "center", mt: 2 }}>
        <Link
          href={`${churchToolsUrl}/?q=forgotpassword`}
          target="_blank"
          rel="noopener noreferrer"
          variant="body2"
        >
          {t.forgotPassword}
        </Link>
      </Box>
      <Divider sx={{ my: 2.5, color: "text.secondary", fontSize: "0.875rem" }}>{t.noAccount}</Divider>
      <Button
        component="a"
        href={`${churchToolsUrl}/register`}
        target="_blank"
        rel="noopener noreferrer"
        variant="outlined"
        fullWidth
        size="large"
      >
        {t.register}
      </Button>
    </>
  );
}
