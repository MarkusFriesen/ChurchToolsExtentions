import { Suspense } from "react";
import { redirect } from "next/navigation";
import Box from "@mui/material/Box";
import Container from "@mui/material/Container";
import Link from "@mui/material/Link";
import LinearProgress from "@mui/material/LinearProgress";
import Typography from "@mui/material/Typography";
import AppHeader from "@/components/AppHeader";
import SongDownloader from "@/components/SongDownloader";
import { branding } from "@/lib/branding";
import { getCurrentUser } from "@/lib/server/auth";

export default async function Home() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return (
    <Box sx={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <AppHeader user={user} />
      <Container maxWidth="lg" component="main" sx={{ flexGrow: 1 }}>
        <Box sx={{ py: { xs: 2, sm: 4 } }}>
          <Suspense fallback={<LinearProgress />}>
            <SongDownloader />
          </Suspense>
        </Box>
      </Container>
      <Box
        component="footer"
        sx={{
          bgcolor: "#1a1a1a",
          color: "rgba(255,255,255,0.75)",
          py: 2,
          px: 2,
          display: "flex",
          justifyContent: "center",
          flexWrap: "wrap",
          gap: 2,
        }}
      >
        <Typography variant="body2">
          © {new Date().getFullYear()} {branding.churchShortName}
        </Typography>
        <Link
          href={branding.websiteUrl}
          target="_blank"
          rel="noopener noreferrer"
          variant="body2"
          sx={{ color: "#1eb1c6" }}
        >
          {branding.websiteLabel}
        </Link>
        <Typography variant="body2">
          Made with{" "}
          <Box component="span" role="img" aria-label="Liebe" sx={{ color: "#e5484d" }}>
            ❤
          </Box>{" "}
          by Markus
        </Typography>
      </Box>
    </Box>
  );
}
