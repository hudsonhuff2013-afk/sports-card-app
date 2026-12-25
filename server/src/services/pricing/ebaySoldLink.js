export function ebaySoldSearchUrl(query) {
  const params = new URLSearchParams({
    _nkw: query,
    LH_Sold: "1",
    LH_Complete: "1",
    _sop: "13", // sort: recently sold
  });
  return `https://www.ebay.com/sch/i.html?${params.toString()}`;
}
