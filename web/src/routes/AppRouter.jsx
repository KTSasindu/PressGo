import { Navigate, Route, Routes } from "react-router-dom";
import ReviewManagementPage from "../pages/admin/ReviewManagementPage.jsx";
import ProfilePage from "../pages/ProfilePage.jsx";
import MainLayout from "../layouts/MainLayout.jsx";
import HomePage from "../pages/HomePage.jsx";
import LoginPage from "../pages/auth/LoginPage.jsx";
import RegisterPage from "../pages/auth/RegisterPage.jsx";
import CustomerDashboard from "../pages/customer/CustomerDashboard.jsx";
import CustomerOrdersPage from "../pages/customer/CustomerOrdersPage.jsx";
import LaundryDetailsPage from "../pages/customer/LaundryDetailsPage.jsx";
import OrderDetailsPage from "../pages/orders/OrderDetailsPage.jsx";
import DriverDashboard from "../pages/driver/DriverDashboard.jsx";
import OwnerDashboard from "../pages/owner/OwnerDashboard.jsx";
import AdminDashboard from "../pages/admin/AdminDashboard.jsx";
import DeliveryManagementPage from "../pages/admin/DeliveryManagementPage.jsx";
import PaymentManagementPage from "../pages/admin/PaymentManagementPage.jsx";
import ShopManagementPage from "../pages/admin/ShopManagementPage.jsx";
import UserManagementPage from "../pages/admin/UserManagementPage.jsx";
import ProtectedRoute from "./ProtectedRoute.jsx";

function AppRouter() {
  return (
    <Routes>
      <Route element={<MainLayout />}>
        <Route path="/" element={<HomePage />} />
        <Route element={<ProtectedRoute />}>
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/laundries/:id" element={<LaundryDetailsPage />} />
        </Route>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route
          element={
            <ProtectedRoute
              allowedRoles={["CUSTOMER", "LAUNDRY_OWNER", "ADMIN"]}
            />
          }
        >
          <Route path="/orders/:id" element={<OrderDetailsPage />} />
        </Route>
        <Route element={<ProtectedRoute allowedRoles={["CUSTOMER"]} />}>
          <Route path="/customer/dashboard" element={<CustomerDashboard />} />
          <Route path="/customer/orders" element={<CustomerOrdersPage />} />
        </Route>
        <Route element={<ProtectedRoute allowedRoles={["DRIVER"]} />}>
          <Route path="/driver/dashboard" element={<DriverDashboard key="active" />} />
          <Route path="/driver/history" element={<DriverDashboard key="history" history />} />
        </Route>
        <Route element={<ProtectedRoute allowedRoles={["LAUNDRY_OWNER"]} />}>
          <Route path="/owner/dashboard" element={<OwnerDashboard />} />
        </Route>
        <Route element={<ProtectedRoute allowedRoles={["ADMIN"]} />}>
          <Route path="/admin/dashboard" element={<AdminDashboard />} />
          <Route path="/admin/deliveries" element={<DeliveryManagementPage />} />
          <Route path="/admin/payments" element={<PaymentManagementPage />} />
          <Route path="/admin/shops" element={<ShopManagementPage />} />
          <Route path="/admin/reviews" element={<ReviewManagementPage />} />
          <Route path="/admin/users" element={<UserManagementPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

export default AppRouter;
