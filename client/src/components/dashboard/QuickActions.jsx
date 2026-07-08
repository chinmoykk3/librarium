import { PlusCircle, BookOpen, Users } from "lucide-react";

import Card from "../common/Card";
import Button from "../common/Button";

function QuickActions() {
  return (
    <Card>
      <h2 className="text-2xl text-white font-bold mb-6">Quick Actions</h2>

      <div className="grid grid-cols-3 gap-4">
        <Button className="flex items-center justify-center gap-2">
          <BookOpen size={20} />
          Add Book
        </Button>

        <Button className="flex items-center justify-center gap-2">
          <Users size={20} />
          Add Member
        </Button>

        <Button className="flex items-center justify-center gap-2">
          <PlusCircle size={20} />
          Issue Book
        </Button>
      </div>
    </Card>
  );
}

export default QuickActions;
