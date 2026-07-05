export function createSampleFile() {
  const csv = `Order Date,Region,Product,Category,Customer,Sales,Cost,Profit,Quantity,Status
2025-01-08,North,Atlas CRM,Software,BluePeak Retail,18400,9200,9200,4,Won
2025-01-19,West,Nova Analytics,Analytics,Urban Hive,22100,12600,9500,3,Won
2025-02-04,South,Atlas CRM,Software,Greenline Foods,14600,9100,5500,2,Won
2025-02-16,East,Relay Support,Services,Northstar Bank,9800,7200,2600,5,Won
2025-03-03,North,Nova Analytics,Analytics,BluePeak Retail,28600,14200,14400,4,Won
2025-03-22,West,Pulse Commerce,Commerce,Urban Hive,17300,15100,2200,2,Won
2025-04-05,South,Relay Support,Services,Greenline Foods,7400,5900,1500,3,Won
2025-04-17,East,Atlas CRM,Software,Northstar Bank,25200,13200,12000,6,Won
2025-05-09,North,Pulse Commerce,Commerce,BluePeak Retail,33600,24800,8800,5,Won
2025-05-21,West,Nova Analytics,Analytics,Urban Hive,41800,19900,21900,6,Won
2025-06-02,South,Atlas CRM,Software,Greenline Foods,11900,8200,3700,2,Won
2025-06-23,East,Relay Support,Services,Northstar Bank,10100,8500,1600,4,Won
2025-07-06,North,Nova Analytics,Analytics,BluePeak Retail,49300,23600,25700,7,Won
2025-07-28,West,Pulse Commerce,Commerce,Urban Hive,15400,13800,1600,2,Won
2025-08-11,South,Relay Support,Services,Greenline Foods,6800,6100,700,2,Won
2025-08-26,East,Atlas CRM,Software,Northstar Bank,27100,14100,13000,5,Won
2025-09-10,North,Pulse Commerce,Commerce,BluePeak Retail,57700,30900,26800,8,Won
2025-09-24,West,Nova Analytics,Analytics,Urban Hive,38400,18300,20100,5,Won
2025-10-07,South,Atlas CRM,Software,Greenline Foods,13200,8700,4500,2,Won
2025-10-29,East,Relay Support,Services,Northstar Bank,8900,7600,1300,3,Won
2025-11-14,North,Nova Analytics,Analytics,BluePeak Retail,61200,29200,32000,8,Won
2025-11-25,West,Pulse Commerce,Commerce,Urban Hive,17800,15200,2600,2,Won
2025-12-12,South,Relay Support,Services,Greenline Foods,7300,6300,1000,2,Won
2025-12-27,East,Atlas CRM,Software,Northstar Bank,29800,15100,14700,6,Won`;

  return new File([csv], "sample-business-sales.csv", { type: "text/csv" });
}
