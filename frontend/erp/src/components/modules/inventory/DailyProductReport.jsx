
import React, { useState, useEffect } from 'react';
import api from '../../../services/api';
import { format } from 'date-fns';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

const DailyProductReport = () => {
  const [reportDate, setReportDate] = useState(
    format(new Date(), 'yyyy-MM-dd')
  );

  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const fetchReport = async (date) => {
    setLoading(true);
    setError(null);

    try {
      const response = await api.get(
        '/inventory/reports/daily-product/',
        { params: { date } }
      );

      setData(response.data.results || []);
    } catch (err) {
      console.error(err);
      setError(
        err.response?.data?.error || 'Failed to load report'
      );
      setData([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReport(reportDate);
  }, [reportDate]);

  const handleDateChange = (e) => {
    setReportDate(e.target.value);
  };

  // Calculate totals
  const totals = data.reduce(
    (acc, row) => {
      acc.opening += Number(row.opening_stock || 0);
      acc.purchase += Number(row.purchase_qty || 0);
      acc.sales += Number(row.sales_qty || 0);
      acc.closing += Number(row.closing_stock || 0);
      return acc;
    },
    { opening: 0, purchase: 0, sales: 0, closing: 0 }
  );

  // Export data
  const exportData = data.map((row) => ({
    'Product Code': row.code,
    'Product Name': row.name,
    'UOM': row.uom,
    'Opening Stock': Number(row.opening_stock || 0),
    'Purchase': Number(row.purchase_qty || 0),
    'Sales': Number(row.sales_qty || 0),
    'Closing Stock': Number(row.closing_stock || 0),
  }));

  const getExportRows = () => [
    ...exportData,
    {
      'Product Code': '',
      'Product Name': 'TOTAL',
      'UOM': '',
      'Opening Stock': totals.opening,
      'Purchase': totals.purchase,
      'Sales': totals.sales,
      'Closing Stock': totals.closing,
    },
  ];

  // Excel Download
  const downloadExcel = () => {
    if (!data.length) return;

    const worksheet = XLSX.utils.json_to_sheet(getExportRows());

    XLSX.utils.sheet_add_aoa(
      worksheet,
      [['Daily Product Stock Report', `Report Date: ${reportDate}`]],
      { origin: 'A1' }
    );

    // Add spacing before table
    XLSX.utils.sheet_add_json(
      worksheet,
      getExportRows(),
      { origin: 'A4' }
    );

    worksheet['!cols'] = [
      { wch: 15 },
      { wch: 25 },
      { wch: 12 },
      { wch: 18 },
      { wch: 15 },
      { wch: 15 },
      { wch: 18 },
    ];

    const workbook = XLSX.utils.book_new();

    XLSX.utils.book_append_sheet(
      workbook,
      worksheet,
      'Daily Product Report'
    );

    XLSX.writeFile(
      workbook,
      `Daily_Product_Report_${reportDate}.xlsx`
    );
  };

  // CSV Download
  const downloadCSV = () => {
    if (!data.length) return;

    const worksheet = XLSX.utils.json_to_sheet(getExportRows());
    const csv = XLSX.utils.sheet_to_csv(worksheet);

    const blob = new Blob(
      ['\uFEFF' + csv],
      { type: 'text/csv;charset=utf-8;' }
    );

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');

    link.href = url;
    link.download = `Daily_Product_Report_${reportDate}.csv`;
    link.click();

    URL.revokeObjectURL(url);
  };

  // PDF Download
  const downloadPDF = () => {
    if (!data.length) return;

    const doc = new jsPDF('landscape');

    doc.setFontSize(18);
    doc.text('Daily Product Stock Report', 14, 15);

    doc.setFontSize(10);
    doc.text(`Report Date: ${reportDate}`, 14, 23);

    autoTable(doc, {
      startY: 30,
      head: [[
        'Code',
        'Product Name',
        'UOM',
        'Opening Stock',
        'Purchase',
        'Sales',
        'Closing Stock',
      ]],
      body: [
        ...data.map((row) => [
          row.code,
          row.name,
          row.uom,
          Number(row.opening_stock || 0).toFixed(2),
          Number(row.purchase_qty || 0).toFixed(2),
          Number(row.sales_qty || 0).toFixed(2),
          Number(row.closing_stock || 0).toFixed(2),
        ]),
        [
          '',
          'TOTAL',
          '',
          totals.opening.toFixed(2),
          totals.purchase.toFixed(2),
          totals.sales.toFixed(2),
          totals.closing.toFixed(2),
        ],
      ],
      styles: {
        fontSize: 9,
        cellPadding: 3,
      },
      headStyles: {
        fillColor: [37, 99, 235],
      },
      footStyles: {
        fontStyle: 'bold',
      },
      didParseCell: (hookData) => {
        if (hookData.row.index === data.length) {
          hookData.cell.styles.fontStyle = 'bold';
          hookData.cell.styles.fillColor = [229, 231, 235];
        }
      },
    });

    doc.save(`Daily_Product_Report_${reportDate}.pdf`);
  };

  return (
    <div className="p-4 md:p-6 bg-white rounded-lg shadow">

      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 mb-6">

        <div>
          <h1 className="text-2xl font-bold text-gray-800">
            Daily Product Stock Report
          </h1>

          <p className="text-sm text-gray-500 mt-1">
            Opening Stock + Purchases + Sales (Quantity only)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">

          <label className="text-sm font-medium text-gray-700">
            Report Date:
          </label>

          <input
            type="date"
            value={reportDate}
            onChange={handleDateChange}
            className="border border-gray-300 rounded-md px-3 py-2 text-sm"
          />

          <button
            onClick={() => fetchReport(reportDate)}
            disabled={loading}
            className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-md text-sm font-medium disabled:opacity-50"
          >
            {loading ? 'Loading...' : 'Refresh'}
          </button>

          {/* Download Options */}
          <button
            onClick={downloadExcel}
            disabled={loading || !data.length}
            className="bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-md text-sm font-medium disabled:opacity-50"
          >
            Excel
          </button>

          <button
            onClick={downloadCSV}
            disabled={loading || !data.length}
            className="bg-gray-700 hover:bg-gray-800 text-white px-4 py-2 rounded-md text-sm font-medium disabled:opacity-50"
          >
            CSV
          </button>

          <button
            onClick={downloadPDF}
            disabled={loading || !data.length}
            className="bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded-md text-sm font-medium disabled:opacity-50"
          >
            PDF
          </button>

        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="mb-4 p-3 bg-red-50 text-red-700 rounded-md text-sm">
          {error}
        </div>
      )}

      {/* Table */}
      <div className="overflow-x-auto border rounded-lg">

        <table className="min-w-full divide-y divide-gray-200 text-sm">

          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-3 text-left">Code</th>
              <th className="px-4 py-3 text-left">Product Name</th>
              <th className="px-4 py-3 text-left">UOM</th>
              <th className="px-4 py-3 text-right">Opening Stock</th>
              <th className="px-4 py-3 text-right">Purchase</th>
              <th className="px-4 py-3 text-right">Sales</th>
              <th className="px-4 py-3 text-right">Closing Stock</th>
            </tr>
          </thead>

          <tbody className="bg-white divide-y divide-gray-100">

            {loading ? (
              <tr>
                <td colSpan="7" className="px-4 py-8 text-center">
                  Loading report...
                </td>
              </tr>
            ) : data.length === 0 ? (
              <tr>
                <td colSpan="7" className="px-4 py-8 text-center text-gray-500">
                  No data found for this date
                </td>
              </tr>
            ) : (
              data.map((row) => (
                <tr key={row.item_id} className="hover:bg-gray-50">

                  <td className="px-4 py-3 font-medium">
                    {row.code}
                  </td>

                  <td className="px-4 py-3">
                    {row.name}
                  </td>

                  <td className="px-4 py-3">
                    {row.uom}
                  </td>

                  <td className="px-4 py-3 text-right">
                    {Number(row.opening_stock || 0).toFixed(2)}
                  </td>

                  <td className="px-4 py-3 text-right text-blue-600 font-medium">
                    {Number(row.purchase_qty || 0).toFixed(2)}
                  </td>

                  <td className="px-4 py-3 text-right text-red-600 font-medium">
                    {Number(row.sales_qty || 0).toFixed(2)}
                  </td>

                  <td className="px-4 py-3 text-right font-semibold">
                    {Number(row.closing_stock || 0).toFixed(2)}
                  </td>

                </tr>
              ))
            )}

          </tbody>

          {!loading && data.length > 0 && (
            <tfoot className="bg-gray-100 font-semibold">
              <tr>
                <td colSpan="3" className="px-4 py-3 text-right">
                  TOTAL
                </td>

                <td className="px-4 py-3 text-right">
                  {totals.opening.toFixed(2)}
                </td>

                <td className="px-4 py-3 text-right text-blue-700">
                  {totals.purchase.toFixed(2)}
                </td>

                <td className="px-4 py-3 text-right text-red-700">
                  {totals.sales.toFixed(2)}
                </td>

                <td className="px-4 py-3 text-right">
                  {totals.closing.toFixed(2)}
                </td>
              </tr>
            </tfoot>
          )}

        </table>
      </div>
    </div>
  );
};

export default DailyProductReport;
