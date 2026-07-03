import LoginForm from "../components/forms/LoginForm";

function Login() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-900 p-6">
      <div className="w-full max-w-6xl bg-slate-800 rounded-3xl overflow-hidden shadow-2xl grid lg:grid-cols-2">
        {/* LEFT */}

        <div className="bg-gradient-to-br from-cyan-600 via-blue-600 to-indigo-700 p-16 text-white flex flex-col justify-center">
          <h1 className="text-6xl font-black">📚 Librarium</h1>

          <p className="mt-4 text-xl">AI Powered Library Management System</p>

          <div className="mt-12 space-y-4 text-lg">
            <p>✔ Smart Book Management</p>

            <p>✔ Student Management</p>

            <p>✔ Borrow & Return Books</p>

            <p>✔ Reports & Analytics</p>
          </div>
        </div>

        {/* RIGHT */}

        <div className="bg-slate-900 flex items-center justify-center p-16">
          <LoginForm />
        </div>
      </div>
    </div>
  );
}

export default Login;
