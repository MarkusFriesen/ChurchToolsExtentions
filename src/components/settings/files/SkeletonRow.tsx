import Box from "@mui/material/Box";
import Skeleton from "@mui/material/Skeleton";
import { ROW_LAYOUT } from "./rowLayout";

/** Stands in for a file that is still loading. */
export default function SkeletonRow() {
  return (
    <Box sx={ROW_LAYOUT}>
      <Box sx={{ gridArea: "info" }}>
        <Skeleton width="45%" />
        <Skeleton width="65%" sx={{ display: { xs: "none", md: "block" } }} />
      </Box>
      <Box sx={{ gridArea: "dates" }}>
        <Skeleton width="70%" />
      </Box>
      <Skeleton width={90} sx={{ gridArea: "actions", justifySelf: "end" }} />
    </Box>
  );
}
