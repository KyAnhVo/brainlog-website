import { Box, FormControl, InputLabel, MenuItem, Pagination, Select } from '@mui/material';
import { PAGE_SIZES, type PageSize } from '@/lib/tracking';

// Rows-per-page select plus page buttons, for tables backed by a paginated list endpoint
// ({ page, pageCount, pageSize }). There is no total row count, so MUI TablePagination doesn't fit.
export default function PaginationBar({
  id,
  page,
  pageCount,
  pageSize,
  onPage,
  onPageSize,
}: {
  id: string,
  page: number,
  pageCount: number,
  pageSize: number,
  onPage: (page: number) => void,
  onPageSize: (pageSize: PageSize) => void,
}) {
  const labelId = `${id}-page-size-label`;
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, mt: 2, flexWrap: 'wrap' }}>
      <FormControl size="small" sx={{ minWidth: 120 }}>
        <InputLabel id={labelId}>Rows per page</InputLabel>
        <Select
          labelId={labelId}
          label="Rows per page"
          value={pageSize}
          onChange={(e) => onPageSize(Number(e.target.value) as PageSize)}
        >
          {PAGE_SIZES.map((size) => <MenuItem key={size} value={size}>{size}</MenuItem>)}
        </Select>
      </FormControl>
      <Pagination
        count={pageCount}
        page={page}
        onChange={(_, p) => onPage(p)}
        color="primary"
        showFirstButton
        showLastButton
      />
    </Box>
  );
}
