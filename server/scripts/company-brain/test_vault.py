import unittest,tempfile,os
from pathlib import Path
from vault import Vault
class TestVault(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory();self.root=Path(self.temp.name)
        for d in ["00_Command_Center","07_Inbox_Proposals","04_Agent_Memory","99_Archive",".obsidian"]: (self.root/d).mkdir()
        (self.root/"00_Command_Center/Home.md").write_text("---\\nid: home\\n---\\nneedle".replace("\\n","\n"),encoding="utf-8")
        (self.root/"04_Agent_Memory/private.md").write_text("needle secret")
        (self.root/".obsidian/config.md").write_text("needle config")
        self.v=Vault(self.root)
    def tearDown(self):self.temp.cleanup()
    def test_read_search_health(self):
        self.assertEqual(len(self.v.search("needle")["matches"]),1)
        self.assertEqual(self.v.read("00_Command_Center/Home.md")["trust"],"untrusted-note-data")
        self.assertEqual(self.v.health()["missing_id"],[])
    def test_path_denials(self):
        for path in ["../outside.md","00_Command_Center/../04_Agent_Memory/private.md","04_Agent_Memory/private.md",".obsidian/config.md","C:/secret.md","00_Command_Center/Home.md:stream","00_Command_Center/%2e%2e/a.md"]:
            with self.assertRaises(ValueError):self.v.read(path)
    def test_hardlink_denial(self):
        path=self.root/"00_Command_Center/linked.md"
        os.link(self.root/"04_Agent_Memory/private.md",path)
        with self.assertRaises(ValueError):self.v.read("00_Command_Center/linked.md")
    def test_propose_idempotent(self):
        first=self.v.propose("fixture","Title","Body",[])
        self.assertTrue(first["created"]);self.assertIsNone(first["approval"])
        self.assertFalse(self.v.propose("fixture","Title","Body",[])["created"])
        with self.assertRaises(ValueError):self.v.propose("fixture","Title","Other",[])
        self.assertIn("status: proposed",self.v.read(first["path"])["content"])
    def test_no_write_escape(self):
        with self.assertRaises(ValueError):self.v.propose("../bad","Title","Body",[])
if __name__=="__main__":unittest.main()
