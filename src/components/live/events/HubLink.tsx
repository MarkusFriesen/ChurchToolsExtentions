"use client";

import { useState } from "react";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import Link from "@mui/material/Link";
import RouterOutlinedIcon from "@mui/icons-material/RouterOutlined";
import QrCode from "@/components/hub/QrCode";
import { hubLiveUrl } from "@/lib/hubLink";
import { tourMark } from "@/lib/client/tourSteps";
import { useT } from "@/i18n/client";

/**
 * At the top of the Live list: the way to the offline hub at church, as a link for this device and a QR code for
 * another one. A link only: this app cannot get its songs from the hub, as an https page may not ask a plain http
 * computer.
 */
export default function HubLink({ hubLink }: { hubLink: string }) {
  const { hub: { link: t, page }, common } = useT();
  const [open, setOpen] = useState(false);
  const url = hubLiveUrl(hubLink);
  return (
    <>
      <Button
        {...tourMark("hub-link")}
        startIcon={<RouterOutlinedIcon />}
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
      >
        {t.button}
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} maxWidth="xs" fullWidth aria-labelledby="hub-link-title">
        <DialogTitle id="hub-link-title">{t.button}</DialogTitle>
        <DialogContent sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 2 }}>
          <QrCode text={url} label={page.qrLabel(url)} size={220} />
          <Link href={url} sx={{ overflowWrap: "anywhere", textAlign: "center" }}>{url}</Link>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)}>{common.close}</Button>
          <Button variant="contained" href={url}>{t.open}</Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
