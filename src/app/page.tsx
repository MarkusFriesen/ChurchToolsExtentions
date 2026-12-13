import { Suspense } from "react";
import { redirect } from "next/navigation";
import Box from "@mui/material/Box";
import Container from "@mui/material/Container";
import LinearProgress from "@mui/material/LinearProgress";
import Typography from "@mui/material/Typography";
import AppHeader from "@/components/AppHeader";
import SongDownloader from "@/components/SongDownloader";
import { getCurrentUser } from "@/lib/server/auth";
import { getBranding } from "@/lib/server/branding";

export default async function Home() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  // the church's name as its ChurchTools instance (or CHURCH_NAME) gives it; cached in memory
  const { churchShortName } = await getBranding();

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
        {churchShortName && (
          <Typography variant="body2">
            © {new Date().getFullYear()} {churchShortName}
          </Typography>
        )}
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
