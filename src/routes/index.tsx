import { Route, Routes } from "react-router-dom";
import ClienteGestaoArmazem from "@/pages/cliente/ClienteGestaoArmazem";

const AppRoutes = () => {
  return (
    <Routes>
      <Route path="/" element={<ClienteGestaoArmazem />} />
      <Route path="/armazem" element={<ClienteGestaoArmazem />} />
      <Route
        path="/duplicate-alert-placeholder"
        element={<div>ainda não está informando no painel do estoque que tem item duplicado</div>}
      />
    </Routes>
  );
};

export default AppRoutes;