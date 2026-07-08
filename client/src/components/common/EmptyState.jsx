function EmptyState({ title = "No Data Found" }) {
  return (
    <div className="text-center py-12 text-gray-400">
      <h2 className="text-xl">{title}</h2>
    </div>
  );
}

export default EmptyState;
