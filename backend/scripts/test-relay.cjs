const { ConsoleConnection, ConnectionEvent, } = require("@slippi/slippi-js/node");
const conn = new ConsoleConnection();
conn.on(ConnectionEvent.DATA, () => console.log("Received data from Slippi"));
conn.on(ConnectionEvent.ERROR, (error) => console.error(error));
conn.on(ConnectionEvent.STATUS_CHANGE, (status) => console.log(status));
conn.connect("127.0.0.1", 53742, false, 2000);
