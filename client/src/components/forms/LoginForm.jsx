import { useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../../services/api";

function LoginForm() {
  const navigate = useNavigate();

  const [email, setEmail] = useState("");

  const [password, setPassword] = useState("");

  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();

    try {
      setLoading(true);

      const res = await api.post("/auth/login", {
        email,
        password,
      });

      localStorage.setItem("token", res.data.token);

      localStorage.setItem("user", JSON.stringify(res.data.user));

      navigate("/dashboard");
    } catch (err) {
      alert(err.response?.data?.message || "Login Failed");
    }

    setLoading(false);
  };

  return (
    <form onSubmit={submit} className="w-full max-w-md">
      <h1 className="text-4xl font-bold text-white mb-8">Welcome Back</h1>

      <input
        className="w-full p-4 rounded-xl mb-4 bg-slate-800 border border-slate-700 text-white"
        placeholder="Email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />

      <input
        type="password"
        className="w-full p-4 rounded-xl mb-6 bg-slate-800 border border-slate-700 text-white"
        placeholder="Password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />

      <button
        disabled={loading}
        className="w-full p-4 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold"
      >
        {loading ? "Logging in..." : "Login"}
      </button>
    </form>
  );
}

export default LoginForm;
