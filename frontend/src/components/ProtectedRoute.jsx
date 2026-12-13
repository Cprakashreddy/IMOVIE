import { Navigate, useLocation as useRouterLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export const ProtectedRoute = ({ children, allowedRoles }) => {
  const { isAuthenticated, user, loading } = useAuth();
  const location = useRouterLocation();

  if (loading) {
    return (
      <div className="container section">
        <div className="state-box">
          <div className="spinner" />
          <p>Verifying your session...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user?.role)) {
    return (
      <div className="container section">
        <div className="alert alert-error">
          <div>
            <strong>Access Denied:</strong> You need {allowedRoles.join(' or ')} privileges to view this page.
          </div>
        </div>
      </div>
    );
  }

  return children;
};
