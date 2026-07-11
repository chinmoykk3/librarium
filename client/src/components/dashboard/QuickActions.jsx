import { useNavigate } from "react-router-dom";

import { BookOpen, Users, PlusCircle, ArrowRight } from "lucide-react";

import Card from "../common/Card";

function QuickActions() {
  const navigate = useNavigate();

  const actions = [
    {
      title: "Add Book",
      description: "Create a new book record",
      icon: BookOpen,
      color: "bg-cyan-500/20 text-cyan-400",
      path: "/add-book",
    },
    {
      title: "Add Member",
      description: "Register a new member",
      icon: Users,
      color: "bg-green-500/20 text-green-400",
      path: "/add-member",
    },
    {
      title: "Issue Book",
      description: "Issue a book instantly",
      icon: PlusCircle,
      color: "bg-yellow-500/20 text-yellow-400",
      path: "/issue-book",
    },
  ];

  return (
    <Card>
      {/* Header */}
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-white">Quick Actions</h2>

        <p className="text-gray-400 text-sm mt-1">
          Frequently used library operations
        </p>
      </div>

      <div className="space-y-4">
        {actions.map((action) => {
          const Icon = action.icon;

          return (
            <button
              key={action.title}
              onClick={() => navigate(action.path)}
              className="w-full flex items-center justify-between bg-[#1F2937] hover:bg-[#273549] border border-gray-800 hover:border-cyan-500 rounded-2xl p-5 transition-all duration-300 group"
            >
              <div className="flex items-center gap-4">
                <div
                  className={`w-14 h-14 rounded-xl flex items-center justify-center ${action.color}`}
                >
                  <Icon size={26} />
                </div>

                <div className="text-left">
                  <h3 className="text-white font-semibold">{action.title}</h3>

                  <p className="text-gray-400 text-sm">{action.description}</p>
                </div>
              </div>

              <ArrowRight
                size={22}
                className="text-gray-500 group-hover:text-cyan-400 transition"
              />
            </button>
          );
        })}
      </div>
    </Card>
  );
}

export default QuickActions;
