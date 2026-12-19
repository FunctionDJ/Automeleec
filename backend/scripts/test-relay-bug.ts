const {
	Command,
	ConnectionEvent,
	ConsoleConnection,
	SlpStream,
	SlpStreamEvent,
} = await import("@slippi/slippi-js/node"); // imported like this because of linked tsx issue

const conn = new ConsoleConnection({ autoReconnect: true });
const stream = new SlpStream();

conn.on(ConnectionEvent.DATA, (data) => {
	stream.process(data);
});

stream.on(SlpStreamEvent.COMMAND, ({ command, payload }) => {
	if (command === Command.GAME_END) {
		console.log("GAME_END", payload);
	}
});

await conn.connect("127.0.0.1", 53742, false, 2000);
