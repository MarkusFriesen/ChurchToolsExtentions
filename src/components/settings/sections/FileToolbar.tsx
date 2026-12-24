"use client";

import { useRef, type ChangeEvent } from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import TextField from "@mui/material/TextField";
import ClearIcon from "@mui/icons-material/Clear";
import SearchIcon from "@mui/icons-material/Search";
import UploadFileIcon from "@mui/icons-material/UploadFile";
import { useT } from "@/i18n/client";

interface FileToolbarProps {
  search: string;
  onSearch: (text: string) => void;
  canUpload: boolean;
  uploading: boolean;
  /** A synchronization is running: no uploads meanwhile. */
  locked: boolean;
  /** File types that can be uploaded. */
  extensions: string[];
  onUpload: (file: File) => void;
}

/** Search in the song files, and upload of a new one. */
export default function FileToolbar(props: FileToolbarProps) {
  const { search, onSearch, canUpload, uploading, locked, extensions, onUpload } = props;
  const { settings: { page: t } } = useT();
  const inputRef = useRef<HTMLInputElement>(null);

  const onFileChosen = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) onUpload(file);
  };
  const searchIcon = <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment>;
  const clearButton = (
    <InputAdornment position="end">
      <IconButton size="small" aria-label={t.clearSearch} onClick={() => onSearch("")}>
        <ClearIcon fontSize="small" />
      </IconButton>
    </InputAdornment>
  );

  return (
    <Box
      sx={{
        display: "flex",
        gap: 1.5,
        alignItems: "center",
        mt: 3,
        mb: 1.5,
        flexWrap: { xs: "wrap", sm: "nowrap" },
      }}
    >
      <TextField
        size="small"
        placeholder={t.searchPlaceholder}
        value={search}
        onChange={(e) => {
          onSearch(e.target.value);
          window.scrollTo({ top: 0 });
        }}
        sx={{ flex: 1, minWidth: 220 }}
        slotProps={{
          htmlInput: { "aria-label": t.searchLabel },
          input: { startAdornment: searchIcon, endAdornment: search ? clearButton : undefined },
        }}
      />
      {canUpload && (
        <>
          <Button
            startIcon={uploading ? <CircularProgress size={16} color="inherit" /> : <UploadFileIcon />}
            onClick={() => inputRef.current?.click()}
            disabled={uploading || locked}
            sx={{ flex: "none" }}
          >
            {t.uploadFile}
          </Button>
          <input ref={inputRef} type="file" hidden accept={extensions.join(",")} onChange={onFileChosen} />
        </>
      )}
    </Box>
  );
}
