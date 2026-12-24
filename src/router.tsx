import React from 'react';
import { createBrowserRouter, Navigate, Outlet } from 'react-router-dom';
import App from './App';
import { QrGenerator } from './components/QrGenerator';
import { Gallery } from './components/Gallery';
import { ImageConverter } from './components/ImageConverter';
import { AdminDashboard } from './views/AdminDashboard';
import { VoucherLanding } from './features/vouchers/VoucherLanding';
import { VoucherOrderPage } from './features/vouchers/VoucherOrderPage';



/**
 * 🔀 Router Configuration
 *
 * Routes:
 *   /              → Home/Catalog Page
 *   /blog          → Blog Page
 *   /qr            → QR Generator Page (Public)
 *   /menu/:slug    → Item Detail Modal (seo-friendly product link)
 */
export const router = createBrowserRouter([
  {
    path: '/qr',
    element: <QrGenerator />,
  },
  {
    path: '/gallery',
    element: <Gallery />,
  },
  {
    path: '/converter',
    element: <ImageConverter />,
  },
  {
    path: '/admin',
    element: <AdminDashboard />,
  },
  {
    path: '/voucher',
    element: <VoucherLanding />,
  },
  {
    path: '/voucher/pesanan/:publicId',
    element: <VoucherOrderPage />,
  },
  {
    path: '*',
    element: <App />,
    errorElement: <ErrorPage />
  }
]);

function ErrorPage() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-amber-50 to-orange-100 dark:from-gray-900 dark:to-gray-800 flex items-center justify-center p-4">
      <div className="text-center">
        <h1 className="text-5xl font-bold text-gray-900 dark:text-white mb-4">404</h1>
        <p className="text-xl text-gray-600 dark:text-gray-400 mb-8">
          Halaman tidak ditemukan
        </p>
        <a
          href="/"
          className="inline-block px-6 py-3 bg-amber-600 hover:bg-amber-700 text-white font-semibold rounded-lg transition-colors"
        >
          Kembali ke Home
        </a>
      </div>
    </div>
  );
}

export default router;
