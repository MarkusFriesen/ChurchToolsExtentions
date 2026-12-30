import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import TourButton from "@/components/tour/TourButton";

/** The heading of a page on the hub computer, with the button for its tour. */
export default function HubTitle({ title }: { title: string }) {
  return (
    <Box sx={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 1, mb: 2 }}>
      <Typography variant="h5" component="h2">{title}</Typography>
      <TourButton size="small" />
    </Box>
  );
}
