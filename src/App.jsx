import { BrowserRouter, Routes, Route } from "react-router-dom";
import Home from "./Home";
import Questionnaire from "./Questionnaire";
import Admin from "./Admin";
import Anciens from "./Anciens"
import SocialComposer from "./SocialComposer";

export default function App(){
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home/>} />
        <Route path="/soumettre" element={<Questionnaire/>} />
        <Route path="/admin" element={<Admin />} />
        <Route path="/anciens" element={<Anciens />} />
        <Route path="/admin/social" element={<SocialComposer />} />
      </Routes>
    </BrowserRouter>
  );
}
